const { throwOnSendError } = require("./mailer");

const clientReturning = (result) => {
  const send = jest.fn().mockResolvedValue(result);
  return { client: { emails: { send } }, send };
};

describe("throwOnSendError", () => {
  test("resolves with the provider's result when error is null", async () => {
    const { client, send } = clientReturning({ data: { id: "abc" }, error: null });
    const mailer = throwOnSendError(client);
    await expect(mailer.emails.send({ to: "a@b.co" })).resolves.toEqual({ data: { id: "abc" }, error: null });
    expect(send).toHaveBeenCalledWith({ to: "a@b.co" });
  });

  test("throws when the response carries an error, keeping the original as cause", async () => {
    const original = { name: "validation_error", message: "domain not verified" };
    const { client } = clientReturning({ data: null, error: original });
    const mailer = throwOnSendError(client);
    const failure = await mailer.emails.send({ to: "a@b.co" }).catch((e) => e);
    expect(failure).toBeInstanceOf(Error);
    expect(failure.message).toBe("domain not verified");
    expect(failure.cause).toBe(original);
  });

  test("falls back to a plain message when the error has none", async () => {
    const { client } = clientReturning({ data: null, error: { name: "application_error" } });
    await expect(throwOnSendError(client).emails.send({})).rejects.toThrow("Email could not be sent");
  });

  test("a client that itself throws still throws", async () => {
    const client = { emails: { send: jest.fn().mockRejectedValue(new Error("network down")) } };
    await expect(throwOnSendError(client).emails.send({})).rejects.toThrow("network down");
  });

  test("the thrown error does not carry the recipient or the body", async () => {
    const { client } = clientReturning({ data: null, error: { message: "rate limited" } });
    const failure = await throwOnSendError(client)
      .emails.send({ to: "private@person.example", html: "<p>secret body</p>" })
      .catch((e) => e);
    expect(JSON.stringify([failure.message, failure.cause])).not.toMatch(/private@person|secret body/);
  });
});
