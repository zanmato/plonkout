package system_test

import (
	"net/http"
	"testing"

	"github.com/zanmato/plonkout/server/internal/platform/apitest"
	"github.com/zanmato/plonkout/server/internal/system"
)

func TestClientConfigNamesTheMCPAddress(t *testing.T) {
	h := apitest.New(t)
	var config system.ClientConfig
	h.Expect(h.Do(http.MethodGet, "/config", nil, ""), http.StatusOK).Decode(t, &config)
	if config.MCPURL != apitest.Origin+"/mcp" {
		t.Fatalf("expected the MCP address under the base URL, got %q", config.MCPURL)
	}
}
