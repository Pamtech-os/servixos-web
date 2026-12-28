// Sign-in pages only: the public business sites (app/sites) have no loading screen, so moving
// between their pages keeps the current page on screen until the next one is ready.
export default function Loading() {
  return (
    <div className='flex min-h-screen items-center justify-center bg-background'>
      <div className='h-10 w-10 animate-spin rounded-full border-2 border-primary/30 border-t-primary' />
    </div>
  );
}
