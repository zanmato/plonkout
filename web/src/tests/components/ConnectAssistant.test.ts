import { describe, it, expect, afterEach, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import ConnectAssistantSheet from "@/components/ConnectAssistantSheet.vue";
import McpAddress from "@/components/McpAddress.vue";
import Plan from "@/views/Plan.vue";
import { API } from "../mocks/backend";

// The address comes from the server, under its public base URL
const MCP = `${API}/mcp`;

const RouterLinkStub = {
  name: "RouterLink",
  props: ["to"],
  template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
};

describe("connecting an assistant", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("opens from the Plan header", async () => {
    const wrapper = mount(Plan, { attachTo: document.body, global: { plugins: [PrimeVue], stubs: { RouterLink: RouterLinkStub } } });
    await flushPromises();
    const button = wrapper.find('[data-testid="connect-assistant-button"]');
    expect(button.attributes("aria-label")).toBe("Connect an assistant");
    expect(button.find("svg").exists()).toBe(true);
    await button.trigger("click");
    await flushPromises();
    expect(document.querySelector('[data-testid="connect-assistant"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("shows the server's MCP address, the steps and a way to disconnect", async () => {
    const wrapper = mount(ConnectAssistantSheet, { attachTo: document.body, global: { stubs: { RouterLink: RouterLinkStub } } });
    await flushPromises();
    const text = document.body.textContent!;
    expect(text).toContain("Connect an assistant");
    expect(text).toContain("Claude, ChatGPT and other assistants that support MCP");
    expect(text).toContain("add this address as a custom connector");
    expect(text).toContain("Sign in with your passkey");
    const field = document.querySelector('[data-testid="mcp-url"]') as HTMLInputElement;
    expect(field.value).toBe(MCP);
    expect(field.readOnly).toBe(true);

    const link = document.querySelector('[data-testid="connected-apps-link"]') as HTMLElement;
    expect(JSON.parse(link.dataset.to!)).toEqual({ name: "settings", hash: "#connected-apps" });
    link.click();
    expect(wrapper.emitted("close")).toHaveLength(1);
    wrapper.unmount();
  });

  it("copies the address and says so for a moment", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const wrapper = mount(McpAddress);
    await flushPromises();
    vi.useFakeTimers();
    const button = wrapper.find('[data-testid="mcp-copy"]');
    expect(button.text()).toContain("Copy");
    await button.trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(MCP);
    expect(button.text()).toContain("Copied");
    vi.advanceTimersByTime(2000);
    await flushPromises();
    expect(button.text()).not.toContain("Copied");
    wrapper.unmount();
  });

  it("selects the address with a hint when the clipboard does not answer", async () => {
    const writeText = vi.fn(() => new Promise<void>(() => {}));
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const wrapper = mount(McpAddress, { attachTo: document.body });
    await flushPromises();
    vi.useFakeTimers();
    const input = wrapper.find('[data-testid="mcp-url"]').element as HTMLInputElement;
    await wrapper.find('[data-testid="mcp-copy"]').trigger("click");
    expect(wrapper.find('[data-testid="mcp-copy-hint"]').exists()).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();
    expect(wrapper.find('[data-testid="mcp-copy-hint"]').text()).toContain("The address is selected");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, MCP.length]);
    expect(wrapper.find('[data-testid="mcp-copy"]').text()).not.toContain("Copied");
    wrapper.unmount();
  });
});
