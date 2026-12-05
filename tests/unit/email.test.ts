import { afterEach, describe, expect, it, vi } from "vitest";

import { BrevoEmailSender, parseFrom } from "@/server/notifications/email/brevo";

describe("parseFrom", () => {
  it.each([
    ["Likusio maisto platforma <a@b.lt>", { name: "Likusio maisto platforma", email: "a@b.lt" }],
    ['"Likęs maistas" <a@b.lt>', { name: "Likęs maistas", email: "a@b.lt" }],
    ["<a@b.lt>", { email: "a@b.lt" }],
    [" a@b.lt ", { email: "a@b.lt" }],
  ])("%s", (from, expected) => {
    expect(parseFrom(from)).toEqual(expected);
  });
});

describe("BrevoEmailSender", () => {
  afterEach(() => vi.unstubAllGlobals());
  const msg = { to: "x+k@gmail.com", subject: "S", text: "T", html: "<p>H</p>" };

  it("siunčia per Brevo API su raktu antraštėje", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await new BrevoEmailSender("xkeysib-test", "Platforma <p@gmail.com>").send(msg);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers["api-key"]).toBe("xkeysib-test");
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: "Platforma", email: "p@gmail.com" },
      to: [{ email: "x+k@gmail.com" }],
      subject: "S",
      textContent: "T",
      htmlContent: "<p>H</p>",
    });
  });

  it("klaidos atveju išmeta išimtį (laiškas lieka eilėje)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unverified sender", { status: 400 })));
    await expect(new BrevoEmailSender("k", "p@gmail.com").send(msg)).rejects.toThrow("Brevo klaida 400");
  });
});
