// Count per client: a client's chat can be open in more than one place on a page.
const openChats = new Map<string, number>();

/** Marks a client's chat as on screen; returns the function that undoes it. */
export function registerOpenChat(clientId: string): () => void {
  openChats.set(clientId, (openChats.get(clientId) ?? 0) + 1);
  return () => {
    const next = (openChats.get(clientId) ?? 1) - 1;
    if (next <= 0) openChats.delete(clientId);
    else openChats.set(clientId, next);
  };
}

/** True while this tab shows the client's chat, so a pop-up about it would be noise. */
export function isChatOpen(clientId: string | null | undefined): boolean {
  return !!clientId && openChats.has(clientId) && document.visibilityState === 'visible';
}
