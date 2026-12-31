// Open synchronously from a user gesture so the browser can allow the window.
(() => {
  for (const dock of document.querySelectorAll('#chat-screen > .v9-dock, #chat-screen > .n141-nav')) {
    const b = document.createElement('button');
    b.type = 'button';
    if (dock.matches('.n141-nav')) b.className = 'n141-tab';
    b.title = 'Wabby Theatre';
    b.setAttribute('aria-label', b.title);
    b.innerHTML = '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10h18v10H3zM3 10 2 6l18-4 1 4zM8 5l3 3M14 4l3 3"/></svg><span>Theatre</span>';
    b.onclick = () => {
      const win = window.open('theatre.html','WabbyTheatre','popup,width=1280,height=820,resizable=yes');
      if (win) win.focus();
      else window.open('theatre.html','_blank','noopener');
    };
    dock.insertBefore(b, dock.querySelector('.wr-nav') || dock.lastElementChild);
  }
})();
