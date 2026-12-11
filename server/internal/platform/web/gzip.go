package web

import (
	"compress/gzip"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// gzipMinSize is the smallest body worth compressing, when its length is
// known up front. Smaller ones grow or barely shrink.
const gzipMinSize = 512

var gzipWriters = sync.Pool{New: func() any {
	w, _ := gzip.NewWriterLevel(nil, gzip.DefaultCompression)
	return w
}}

// Gzip compresses JSON, JavaScript, CSS, HTML and SVG responses for clients
// that accept gzip. Everything else, such as images, fonts and event streams,
// passes through as it is.
func Gzip(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Accept-Encoding")
		if r.Method == http.MethodHead || !acceptsGzip(r.Header.Get("Accept-Encoding")) {
			next.ServeHTTP(w, r)
			return
		}
		gw := &gzipResponseWriter{ResponseWriter: w}
		next.ServeHTTP(gw, r)
		// Not deferred: after a panic nothing held back should go out as a 200.
		gw.close()
	})
}

// acceptsGzip reads an Accept-Encoding header. gzip;q=0 refuses it, and so
// does *;q=0 when gzip is not named.
func acceptsGzip(header string) bool {
	accepted := false
	for part := range strings.SplitSeq(header, ",") {
		coding, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		coding = strings.ToLower(strings.TrimSpace(coding))
		if coding != "gzip" && coding != "*" {
			continue
		}
		q := 1.0
		if name, value, ok := strings.Cut(strings.TrimSpace(params), "="); ok && strings.TrimSpace(name) == "q" {
			if parsed, err := strconv.ParseFloat(strings.TrimSpace(value), 64); err == nil {
				q = parsed
			}
		}
		if coding == "gzip" {
			return q > 0
		}
		accepted = q > 0
	}
	return accepted
}

// compressible lists the media types worth compressing.
func compressible(contentType string) bool {
	mediaType, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return false
	}
	switch mediaType {
	case "application/json", "text/html", "text/css", "text/javascript", "application/javascript",
		"image/svg+xml":
		return true
	}
	return strings.HasSuffix(mediaType, "+json")
}

// gzipResponseWriter holds the start of a body back until it knows whether
// compressing pays: the first gzipMinSize bytes, the end of the response or a
// flush, whichever comes first. Only then are the headers sent.
type gzipResponseWriter struct {
	http.ResponseWriter
	gz      *gzip.Writer
	status  int
	buf     []byte
	decided bool
}

// bodiless says a status never carries a body, so there is nothing to wait for.
func bodiless(status int) bool {
	return status == http.StatusNoContent || status == http.StatusNotModified
}

// decide sends the headers, switching to gzip when the body is worth it, and
// then whatever was held back. complete says the held back bytes are all
// there will be before the headers must go out.
func (w *gzipResponseWriter) decide(complete bool) error {
	w.decided = true
	if w.status == 0 {
		w.status = http.StatusOK
	}
	h := w.Header()
	if h.Get("Content-Type") == "" && len(w.buf) > 0 && !bodiless(w.status) {
		h.Set("Content-Type", http.DetectContentType(w.buf))
	}
	if w.compress(complete) {
		h.Del("Content-Length")
		h.Set("Content-Encoding", "gzip")
		// A strong validator names the exact bytes, which are now different.
		if etag := h.Get("ETag"); etag != "" && !strings.HasPrefix(etag, "W/") {
			h.Set("ETag", "W/"+etag)
		}
		w.gz = gzipWriters.Get().(*gzip.Writer)
		w.gz.Reset(w.ResponseWriter)
	}
	w.ResponseWriter.WriteHeader(w.status)
	held := w.buf
	w.buf = nil
	if len(held) == 0 {
		return nil
	}
	_, err := w.write(held)
	return err
}

func (w *gzipResponseWriter) compress(complete bool) bool {
	h := w.Header()
	if w.status < 200 || bodiless(w.status) || w.status == http.StatusPartialContent ||
		h.Get("Content-Encoding") != "" || h.Get("Content-Range") != "" || !compressible(h.Get("Content-Type")) {
		return false
	}
	if length, err := strconv.Atoi(h.Get("Content-Length")); err == nil && length < gzipMinSize {
		return false
	}
	// A short body that is already complete is not worth it.
	return !complete || len(w.buf) >= gzipMinSize
}

func (w *gzipResponseWriter) write(b []byte) (int, error) {
	if w.gz != nil {
		return w.gz.Write(b)
	}
	return w.ResponseWriter.Write(b)
}

func (w *gzipResponseWriter) WriteHeader(status int) {
	if status >= 100 && status < 200 {
		// Informational answers come before the real one.
		w.ResponseWriter.WriteHeader(status)
		return
	}
	if w.decided || w.status != 0 {
		return
	}
	w.status = status
	if bodiless(status) {
		_ = w.decide(true)
	}
}

func (w *gzipResponseWriter) Write(b []byte) (int, error) {
	if w.decided {
		return w.write(b)
	}
	w.buf = append(w.buf, b...)
	if len(w.buf) >= gzipMinSize {
		if err := w.decide(false); err != nil {
			return 0, err
		}
	}
	return len(b), nil
}

// Flush sends what was written so far, so streamed answers still stream. A
// flush before the body is known to be long sends it as it is.
func (w *gzipResponseWriter) Flush() {
	if !w.decided {
		_ = w.decide(true)
	}
	if w.gz != nil {
		_ = w.gz.Flush()
	}
	_ = http.NewResponseController(w.ResponseWriter).Flush()
}

// Unwrap lets http.ResponseController reach the underlying writer.
func (w *gzipResponseWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

// close ends the response: whatever is still held back goes out now.
func (w *gzipResponseWriter) close() {
	if !w.decided {
		_ = w.decide(true)
	}
	if w.gz == nil {
		return
	}
	_ = w.gz.Close()
	w.gz.Reset(nil)
	gzipWriters.Put(w.gz)
	w.gz = nil
}
