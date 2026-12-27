// The Resend client reports a failed send as `{ data: null, error }` rather
// than throwing, so a handler that only awaits it carries on as if the email
// went out. This wraps any client with the same `emails.send` shape so that a
// response carrying an `error` becomes a thrown Error, and `catch` blocks mean
// what they say. Pure: no network, no logging — and never the recipient or
// the body, which are somebody's address and health-app mail.
function throwOnSendError(client) {
  return {
    emails: {
      send: async (payload) => {
        const result = await client.emails.send(payload);
        if (result && result.error) {
          const error = new Error(result.error.message || "Email could not be sent");
          error.cause = result.error;
          throw error;
        }
        return result;
      },
    },
  };
}

module.exports = { throwOnSendError };
