(() => {
  'use strict';
  const ADMIN = 'TheDevilAngel';
  const SESSION = 'cosmicCurrentUserV1';
  const user = () => {
    try {
      const acct = JSON.parse(localStorage.getItem('cosmicCloudAccountV1') || 'null');
      const token = String(acct?.account_token || acct?.accountToken || '').trim();
      if (acct?.username && token) return String(acct.username).trim();
      return localStorage.getItem(SESSION) || 'Guest';
    } catch (_) { return 'Guest'; }
  };
  const allowed = () => String(user()).trim().toLowerCase() === ADMIN.toLowerCase();
  const PRIVATE_SELECTOR = '#cosmic-dev-fab,#cosmic-dev-panel,#cosmic-dev-confirm,#cosmic-dev-accounts-modal,#cosmic-registry-preview,.cosmic-developer-only,[data-cosmic-developer-only]';
  const isRegistryResult = el => el?.nodeType === 1 && el.matches?.('.cosmic-result') && /registry health check/i.test(el.textContent || '');
  function cleanNode(node) {
    if (allowed() || !node) return;
    if (node.nodeType === 3) {
      const parentResult = node.parentElement?.closest?.('.cosmic-result');
      if (isRegistryResult(parentResult)) parentResult.remove();
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.matches?.(PRIVATE_SELECTOR)) { node.remove(); return; }
    node.querySelectorAll?.(PRIVATE_SELECTOR).forEach(el => el.remove());
    if (isRegistryResult(node)) { node.remove(); return; }
    node.querySelectorAll?.('.cosmic-result').forEach(el => { if (isRegistryResult(el)) el.remove(); });
    const parentResult = node.parentElement?.closest?.('.cosmic-result');
    if (isRegistryResult(parentResult)) parentResult.remove();
  }
  function cleanInitial() {
    if (allowed()) return;
    document.querySelectorAll(PRIVATE_SELECTOR).forEach(el => el.remove());
    document.querySelectorAll('.cosmic-result').forEach(el => { if (isRegistryResult(el)) el.remove(); });
  }
  const observer = new MutationObserver(records => {
    if (allowed()) return;
    for (const record of records) {
      for (const node of record.addedNodes || []) cleanNode(node);
    }
  });
  observer.observe(document.documentElement, {childList:true, subtree:true});
  cleanInitial();
})();
