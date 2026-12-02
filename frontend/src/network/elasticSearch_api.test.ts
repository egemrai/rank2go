import { fetchAdminPanelDataViaElasticSearch, fetchOffersViaElasticSearch } from "./elasticSearch_api";

const originalFetch = global.fetch;
const testEnvironment = process.env as Record<string, string | undefined>;
const originalBackend = testEnvironment.REACT_APP_BACKEND_URL;
const fetchMock = jest.fn();

beforeEach(() => {
    testEnvironment.REACT_APP_BACKEND_URL = "https://api.market.example";
    global.fetch = fetchMock as typeof fetch;
    fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ offers: [], totalOfferCount: 0 }) });
});
afterEach(() => {
    global.fetch = originalFetch;
    if (originalBackend === undefined) delete testEnvironment.REACT_APP_BACKEND_URL;
    else testEnvironment.REACT_APP_BACKEND_URL = originalBackend;
});

test("public search preserves special characters in filter and username", async () => {
    const filter = JSON.stringify({ searchInput: "A&B + ? # /" });
    await fetchOffersViaElasticSearch("LolAccount", filter, "Newest", 1, "seller & buyer");
    const [input, options] = fetchMock.mock.calls[0];
    const url = new URL(input);
    expect(url.searchParams.get("filter")).toBe(filter);
    expect(url.searchParams.get("username")).toBe("seller & buyer");
    expect(url.searchParams.get("serviceName")).toBe("LolAccount");
    expect(options.credentials).toBe("include");
});

test("admin search encodes filter values without adding unintended query parameters", async () => {
    const filter = JSON.stringify({ searchInput: "name&index=users" });
    await fetchAdminPanelDataViaElasticSearch(filter, "Oldest", 2, "offers", "LolAccount");
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get("filter")).toBe(filter);
    expect(url.searchParams.getAll("index")).toEqual(["offers"]);
    expect(url.searchParams.get("page")).toBe("2");
});
