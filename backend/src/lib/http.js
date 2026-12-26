class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const found = (doc, what = 'That record') => doc || fail(404, `${what} was not found.`);

module.exports = { HttpError, fail, found };
