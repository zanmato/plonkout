package setting_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/zanmato/plonkout/server/internal/platform/apitest"
)

func TestWeekStartTakesMondayOrSunday(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()

	h.Expect(h.Do(http.MethodPut, "/settings/weekStart", map[string]any{"value": "sunday"}, u.Session), http.StatusNoContent)
	h.Expect(h.Do(http.MethodPut, "/settings/weekStart", map[string]any{"value": "saturday"}, u.Session), http.StatusUnprocessableEntity)
	h.Expect(h.Do(http.MethodPut, "/settings/weekStart", map[string]any{"value": 1}, u.Session), http.StatusUnprocessableEntity)

	var settings map[string]json.RawMessage
	h.Expect(h.Do(http.MethodGet, "/settings", nil, u.Session), http.StatusOK).Decode(t, &settings)
	if string(settings["weekStart"]) != `"sunday"` {
		t.Fatalf("weekStart is %s, want sunday", settings["weekStart"])
	}

	h.Expect(h.Do(http.MethodPut, "/settings/weekStart", map[string]any{"value": "monday"}, u.Session), http.StatusNoContent)
	h.Expect(h.Do(http.MethodGet, "/settings", nil, u.Session), http.StatusOK).Decode(t, &settings)
	if string(settings["weekStart"]) != `"monday"` {
		t.Fatalf("weekStart is %s, want monday", settings["weekStart"])
	}
}
