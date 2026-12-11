package web

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func serve(t *testing.T, h http.Handler, acceptEncoding string) *http.Response {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	if acceptEncoding != "" {
		req.Header.Set("Accept-Encoding", acceptEncoding)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Result()
}

func body(t *testing.T, res *http.Response) string {
	t.Helper()
	var r io.Reader = res.Body
	if res.Header.Get("Content-Encoding") == "gzip" {
		gz, err := gzip.NewReader(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		r = gz
	}
	raw, err := io.ReadAll(r)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func fixed(contentType, content string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if contentType != "" {
			w.Header().Set("Content-Type", contentType)
		}
		_, _ = io.WriteString(w, content)
	})
}

func TestGzipCompressesTextForClientsThatAcceptIt(t *testing.T) {
	big := `{"items":"` + strings.Repeat("plonk ", 500) + `"}`
	for _, contentType := range []string{
		"application/json", "application/problem+json", "text/javascript; charset=utf-8",
		"text/css; charset=utf-8", "text/html; charset=utf-8", "image/svg+xml",
	} {
		res := serve(t, Gzip(fixed(contentType, big)), "gzip, deflate, br")
		if res.Header.Get("Content-Encoding") != "gzip" {
			t.Fatalf("%s was not compressed", contentType)
		}
		if res.Header.Get("Content-Length") != "" {
			t.Fatalf("%s kept the uncompressed length", contentType)
		}
		if !strings.Contains(res.Header.Get("Vary"), "Accept-Encoding") {
			t.Fatalf("%s does not vary on Accept-Encoding", contentType)
		}
		if got := body(t, res); got != big {
			t.Fatalf("%s came back as %q", contentType, got[:40])
		}
	}
}

func TestGzipLeavesTheRestAlone(t *testing.T) {
	big := strings.Repeat("x", 4096)
	cases := []struct {
		name, accept, contentType string
	}{
		{"no Accept-Encoding", "", "application/json"},
		{"gzip refused", "gzip;q=0, br", "application/json"},
		{"everything refused", "*;q=0", "application/json"},
		{"an image", "gzip", "image/png"},
		{"an event stream", "gzip", "text/event-stream"},
	}
	for _, c := range cases {
		res := serve(t, Gzip(fixed(c.contentType, big)), c.accept)
		if res.Header.Get("Content-Encoding") != "" {
			t.Fatalf("%s: compressed", c.name)
		}
		if body(t, res) != big {
			t.Fatalf("%s: the body changed", c.name)
		}
	}

	small := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Content-Length", "2")
		_, _ = io.WriteString(w, "{}")
	})
	if res := serve(t, Gzip(small), "gzip"); res.Header.Get("Content-Encoding") != "" || body(t, res) != "{}" {
		t.Fatal("a tiny body was compressed")
	}

	empty := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNoContent)
	})
	if res := serve(t, Gzip(empty), "gzip"); res.Header.Get("Content-Encoding") != "" {
		t.Fatal("a 204 got a content encoding")
	}
}

func TestGzipAcceptsWildcard(t *testing.T) {
	if !acceptsGzip("*") || !acceptsGzip("br;q=1, *;q=0.5") || acceptsGzip("br") || acceptsGzip("gzip;q=0, *") {
		t.Fatal("Accept-Encoding was misread")
	}
}

func TestGzipFlushesStreamedWrites(t *testing.T) {
	flushed := make(chan string, 1)
	h := Gzip(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"first":true}`)
		if err := http.NewResponseController(w).Flush(); err != nil {
			t.Errorf("flush: %v", err)
		}
		flushed <- "done"
	}))
	res := serve(t, h, "gzip")
	<-flushed
	if res.Header.Get("Content-Encoding") != "gzip" || body(t, res) != `{"first":true}` {
		t.Fatal("a flushed response did not come through compressed")
	}
}
