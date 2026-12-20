import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/app/api/patient-documents/[id]/route";

const { session, findDocument, get } = vi.hoisted(() => ({
  session: vi.fn(),
  findDocument: vi.fn(),
  get: vi.fn(),
}));

vi.mock("../src/lib/auth", () => ({ getCurrentUser: session }));
vi.mock("../src/lib/prisma", () => ({ prisma: { patientDocument: { findFirst: findDocument } } }));
vi.mock("@vercel/blob", () => ({ get }));

const id = "example";
const pathname = "patient-documents/owner/example";
const request = new Request(`https://example.test/api/patient-documents/${id}?preview=1`);
const open = () => GET(request, { params: Promise.resolve({ id }) });

describe("Private patient file downloads", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([null, { role: "ADMIN" }, { role: "PROVIDER" }])("rejects a request without a patient session (%j)", async (user) => {
    session.mockResolvedValue(user);
    expect((await open()).status).toBe(401);
    expect(findDocument).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it("does not read storage for another patient's file", async () => {
    session.mockResolvedValue({ role: "PATIENT", userId: "another-patient" });
    findDocument.mockResolvedValue(null);
    expect((await open()).status).toBe(404);
    expect(findDocument).toHaveBeenCalledWith(expect.objectContaining({
      where: { id, userId: "another-patient", scannedAt: { not: null } },
    }));
    expect(get).not.toHaveBeenCalled();
  });

  it("streams the owner's scanned file with no public redirect or caching", async () => {
    session.mockResolvedValue({ role: "PATIENT", userId: "owner" });
    findDocument.mockResolvedValue({ fileName: "example.jpg", fileUrl: "private-blob:" + pathname });
    get.mockResolvedValue({ statusCode: 200, stream: new Response("mock image").body });
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(await response.text()).toBe("mock image");
    expect(get).toHaveBeenCalledWith(pathname, { access: "private", useCache: false });
  });
});
