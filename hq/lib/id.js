// Short random ids. Uses the crypto that both Node and browsers have, because the hosted page runs this code too.
export const newId = () => [...globalThis.crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, "0")).join("");
