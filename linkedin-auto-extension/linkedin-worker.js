(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const isAuthWall = () => {
    const p = window.location.pathname.toLowerCase();
    return p.includes('/login') || p.includes('/authwall') || p.includes('/checkpoint') || p.includes('/uas/');
  };

  const waitFor = async (fn, timeoutMs = 10000, intervalMs = 300) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const res = fn();
      if (res) return res;
      await sleep(intervalMs);
    }
    return null;
  };

  const queryAllDeep = (selector, root = document) => {
    const out = [];
    const seen = new Set();
    const walk = (node) => {
      if (!node || !node.querySelectorAll) return;
      for (const el of node.querySelectorAll(selector)) {
        if (!seen.has(el)) {
          seen.add(el);
          out.push(el);
        }
      }
      for (const el of node.querySelectorAll('*')) {
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    walk(root);
    return out;
  };

  const visibleButtons = (root = document) => {
    return queryAllDeep('button, a, [role="button"], [role="menuitem"], .artdeco-dropdown__item', root).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
    });
  };

  const normText = (el) => ((el.innerText || el.textContent || el.getAttribute('aria-label') || '') + '').trim();

  const insertIntoEditable = (el, text) => {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
      const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
      if (setter) {
        setter.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    // Contenteditable rich message box
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete', false);
      document.execCommand('insertText', false, text);
    } catch {
      el.textContent = text;
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  window.__o2iFindProfileUrl = async (leadName) => {
    if (isAuthWall()) {
      return { error: 'LinkedIn login or security checkpoint required in Chrome.' };
    }
    const targetLower = (leadName || '').trim().toLowerCase();
    await waitFor(() => document.querySelector('a[href*="/in/"]'), 8000);
    const links = Array.from(document.querySelectorAll('a[href*="/in/"]'));
    for (const a of links) {
      const href = a.href || '';
      if (!href.includes('linkedin.com/in/')) continue;
      const txt = (a.innerText || a.textContent || '').trim().toLowerCase();
      if (!txt) continue;
      if (targetLower && (txt.includes(targetLower) || targetLower.split(' ').every((w) => w.length < 3 || txt.includes(w)))) {
        return { url: href.split('?')[0] };
      }
    }
    return { error: `No clear LinkedIn search match found for "${leadName}". Add LinkedIn URL in CSV.` };
  };

  window.__o2iCompleteComposeMessage = async (job) => {
    try {
      if (isAuthWall()) {
        return { success: false, errorMessage: 'LinkedIn login or security checkpoint required.' };
      }
      const step = (job?.activeStep || 'DM_1').toUpperCase();
      const dmBody = step === 'FOLLOW_UP'
        ? (job?.followUpMessage || job?.dmMessage || '')
        : (job?.dmMessage || job?.followUpMessage || '');
      if (!dmBody.trim()) {
        return { success: false, errorMessage: 'Message body is empty.' };
      }
      const textbox = await waitFor(() => {
        const boxes = queryAllDeep('.msg-form__contenteditable, div[role="textbox"][contenteditable="true"]')
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
        return boxes.length > 0 ? boxes[boxes.length - 1] : null;
      }, 12000);
      if (!textbox) {
        return { success: false, errorMessage: 'LinkedIn message composer did not appear on /messaging/ page.' };
      }
      await sleep(700);
      insertIntoEditable(textbox, dmBody);
      await sleep(1000);
      const formRoot = textbox.closest('.msg-overlay-conversation-bubble, .msg-form, form') || textbox.getRootNode() || document;
      const sendBtn = await waitFor(() => {
        const btn = queryAllDeep('.msg-form__send-button, button[type="submit"]', formRoot)
          .find((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
        if (btn) return btn;
        return visibleButtons(formRoot).find((b) => normText(b).toLowerCase() === 'send');
      }, 5000);
      if (!sendBtn) {
        return { success: false, errorMessage: 'Send button stayed disabled on LinkedIn messaging page.' };
      }
      sendBtn.click();
      await sleep(2000);
      return { success: true, step };
    } catch (err) {
      return { success: false, errorMessage: err?.message || 'Failed inside LinkedIn messaging composer.' };
    }
  };

  window.__o2iSendLinkedIn = async (job) => {
    try {
      if (isAuthWall()) {
        return { success: false, errorMessage: 'LinkedIn is not logged in or hit a security checkpoint in Chrome.' };
      }

      // Wait for main profile actions to render
      const main = await waitFor(() => document.querySelector('main'), 10000);
      if (!main) {
        return { success: false, errorMessage: 'LinkedIn profile page did not load cleanly.' };
      }
      await sleep(1800);

      const step = (job.activeStep || 'DM_1').toUpperCase();
      const dmBody = step === 'FOLLOW_UP'
        ? (job.followUpMessage || job.dmMessage || '')
        : (job.dmMessage || job.followUpMessage || '');
      const connectBody = (job.connectionNote || '').slice(0, 295);

      const profileScope = Array.from(main.querySelectorAll('section')).find((s) => s.querySelector('h1'))
        || main.querySelector('section')
        || main;

      // Search ONLY within the top profile card (never recommendation cards lower in <main>)
      const pickButtonInScopes = (predicate) => visibleButtons(profileScope).find(predicate) || null;

      // 1. Check if Message button is directly available (non-InMail)
      const findMessageBtn = () => pickButtonInScopes((el) => {
        const label = normText(el).toLowerCase();
        const aria = (el.getAttribute('aria-label') || '').toLowerCase();
        const combined = `${label} ${aria}`;
        if (combined.includes('inmail') || combined.includes('unlock') || combined.includes('premium')) return false;
        return label === 'message' || aria.startsWith('message ');
      });

      const findConnectBtn = () => pickButtonInScopes((el) => {
        const label = normText(el).toLowerCase();
        const aria = (el.getAttribute('aria-label') || '').toLowerCase();
        return label === 'connect' || (aria.startsWith('invite ') && aria.includes('connect'));
      });

      const isPending = () => Boolean(pickButtonInScopes((el) => {
        const label = normText(el).toLowerCase();
        return label === 'pending' || label.includes('pending');
      }));

      const isChatBubble = (el) => {
        if (!el) return false;
        if (el.closest?.('.msg-overlay-conversation-bubble, .msg-form')) return true;
        const txt = ((el.innerText || '') + ' ' + (el.getAttribute?.('aria-label') || '')).toLowerCase();
        return txt.includes('open emoji keyboard') || txt.includes('your conversation with');
      };

      const dismissAnyDialog = async () => {
        const closeBtn = queryAllDeep(
          'div[role="dialog"] button[aria-label*="Dismiss"], div[role="dialog"] button[aria-label*="Close"], .artdeco-modal__dismiss'
        ).find((el) => el.getBoundingClientRect().width > 0 && !isChatBubble(el.closest('div[role="dialog"]')));
        if (closeBtn) {
          closeBtn.click();
          await sleep(600);
        } else {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
          await sleep(400);
        }
      };

      // Only attempt direct DM if profile top card doesn't show Connect as primary action
      const topConnectBtn = findConnectBtn();
      let msgBtn = (step !== 'CONNECTION' && !topConnectBtn) ? findMessageBtn() : null;
      if (msgBtn && dmBody.trim()) {
        msgBtn.click();
        const textbox = await waitFor(() => {
          const boxes = queryAllDeep(
            '.msg-form__contenteditable, div[role="textbox"], [contenteditable="true"], [contenteditable="plaintext-only"]'
          ).filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return false;
            return Boolean(el.closest('.msg-overlay-conversation-bubble, .msg-form, div[role="dialog"]'));
          });
          return boxes.length > 0 ? boxes[boxes.length - 1] : null;
        }, 7000);

        if (textbox) {
          const formRoot = textbox.closest('.msg-overlay-conversation-bubble, .msg-form, form, div[role="dialog"]')
            || textbox.getRootNode()
            || document;
          const isPaidInMail = ((formRoot.textContent || '')).toLowerCase().includes('inmail credit');
          if (!isPaidInMail) {
            await sleep(700);
            insertIntoEditable(textbox, dmBody);
            await sleep(1000);

            const sendBtn = await waitFor(() => {
              const btn = queryAllDeep('.msg-form__send-button, button[type="submit"]', formRoot)
                .find((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.getBoundingClientRect().width > 0);
              if (btn) return btn;
              return visibleButtons(formRoot).find((b) => {
                const t = normText(b).toLowerCase();
                return t === 'send' || t.startsWith('send ');
              });
            }, 5000);

            if (sendBtn) {
              sendBtn.click();
              await sleep(2000);
              return { success: true, step };
            }
          }
        }
        // Message required Premium/InMail or didn't open free chat -> dismiss upsell dialog and fall back to Connect + Note
        await dismissAnyDialog();
      }

      // 2. Otherwise try Connect flow (either direct Connect button or inside More menu)
      let connectBtn = findConnectBtn();
      let dropdownLabels = [];
      let pendingInDropdown = false;
      if (!connectBtn) {
        const moreBtn = pickButtonInScopes((el) => {
          const t = normText(el).toLowerCase();
          const a = (el.getAttribute('aria-label') || '').toLowerCase();
          return t === 'more' || a.includes('more actions');
        });
        if (moreBtn) {
          moreBtn.click();
          await sleep(900);
          const openMenus = queryAllDeep('.artdeco-dropdown__content--is-open, [role="menu"], .artdeco-dropdown__content')
            .filter((m) => m.getBoundingClientRect().width > 0);
          const menuButtons = openMenus.length > 0
            ? openMenus.flatMap((m) => visibleButtons(m))
            : visibleButtons(document).filter((el) => Boolean(el.closest('[role="menu"], .artdeco-dropdown__content')));
          dropdownLabels = menuButtons.map((el) => normText(el)).filter(Boolean).slice(0, 10);
          pendingInDropdown = menuButtons.some((el) => {
            const t = normText(el).toLowerCase();
            return t === 'pending' || t.includes('withdraw');
          });
          connectBtn = menuButtons.find((el) => {
            const t = normText(el).toLowerCase();
            const a = (el.getAttribute('aria-label') || '').toLowerCase();
            return t === 'connect' || a.includes('to connect') || a.startsWith('invite ');
          }) || null;
        }
      }

      if (connectBtn) {
        connectBtn.click();
        const getActiveDialog = () => queryAllDeep('div[role="dialog"], .artdeco-modal')
          .find((d) => d.getBoundingClientRect().width > 0 && !isChatBubble(d));

        let dialog = await waitFor(getActiveDialog, 6000);
        if (!dialog) {
          return { success: true, step: 'CONNECTION' };
        }
        await sleep(600);

        const addNoteBtn = visibleButtons(dialog).find((el) => normText(el).toLowerCase().includes('add a note'));
        if (addNoteBtn && connectBody.trim()) {
          addNoteBtn.click();
          await sleep(500);
          dialog = getActiveDialog() || dialog;
          const noteInput = await waitFor(
            () => queryAllDeep('textarea[name="message"], textarea', dialog)[0] || null,
            4000
          );
          if (noteInput) {
            const maxLen = noteInput.maxLength > 0 ? Math.min(noteInput.maxLength, 295) : 200;
            const finalNote = connectBody.length <= maxLen ? connectBody : `${connectBody.slice(0, maxLen - 1)}…`;
            insertIntoEditable(noteInput, finalNote);
            await sleep(700);
          }
        }

        const isSendInviteButton = (el) => {
          const t = normText(el).toLowerCase();
          const a = (el.getAttribute('aria-label') || '').toLowerCase();
          return (
            t === 'send' ||
            t === 'send invitation' ||
            t === 'send invite' ||
            t === 'send without a note' ||
            t.startsWith('send ') ||
            a === 'send' ||
            a.includes('send invitation') ||
            a.includes('send without a note') ||
            a.startsWith('send ')
          );
        };

        const sendInviteBtn = await waitFor(() => {
          const curDialog = getActiveDialog() || dialog;
          return visibleButtons(curDialog).find(isSendInviteButton) || null;
        }, 4500);

        if (!sendInviteBtn) {
          const curDialog = getActiveDialog() || dialog;
          const allDialogBtns = queryAllDeep('button, a, [role="button"]', curDialog)
            .map((b) => `${normText(b)}${b.disabled ? '[disabled]' : ''}`)
            .filter(Boolean)
            .slice(0, 16);
          return {
            success: false,
            errorMessage: `Could not find Send Invite button in LinkedIn modal (Dialog btns: ${allDialogBtns.join(', ')})`,
          };
        }
        sendInviteBtn.click();
        await sleep(1600);
        return { success: true, step: 'CONNECTION' };
      }

      if (isPending() || pendingInDropdown) {
        return { success: false, errorMessage: 'Connection invite is already Pending — DM unlocks once accepted.' };
      }

      const h1Text = (main.querySelector('h1')?.innerText || '').trim();
      const mainLabels = visibleButtons(main).map((b) => normText(b)).filter(Boolean).slice(0, 8);
      return {
        success: false,
        errorMessage: `No free Message/Connect button on ${window.location.pathname} (H1: ${h1Text || 'none'} | Btns: ${mainLabels.join(', ')} | More: ${dropdownLabels.join(', ')})`,
      };
    } catch (err) {
      return { success: false, errorMessage: err?.message || 'Unexpected LinkedIn automation error.' };
    }
  };

  window.__o2iScrapeReplies = async () => {
    try {
      if (isAuthWall()) {
        return { ok: false, error: 'LinkedIn login required to sync replies.', replies: [] };
      }
      await waitFor(
        () => queryAllDeep(
          'li.msg-conversation-listitem, .msg-conversation-card, .msg-conversations-container__convo-item-link, a[href*="/messaging/thread/"]'
        )[0] || null,
        15000
      );
      await sleep(2200);

      let items = queryAllDeep('li.msg-conversation-listitem, .msg-conversation-card');
      if (items.length === 0) {
        items = queryAllDeep('a[href*="/messaging/thread/"]').map((a) => a.closest('li') || a);
      }
      const seenNames = new Set();
      const replies = [];
      for (const li of items.slice(0, 20)) {
        const nameEl = li.querySelector('.msg-conversation-listitem__participant-names, .msg-conversation-card__participant-names, h3, h4, span.truncate');
        const snippetEl = li.querySelector('.msg-conversation-card__message-snippet-body, .msg-conversation-listitem__message-snippet, p');
        const linkEl = li.querySelector('a[href*="/in/"]');
        const senderName = (nameEl?.innerText || '').replace(/\s+/g, ' ').trim();
        const snippet = (snippetEl?.innerText || '').replace(/\s+/g, ' ').trim();
        const profileUrl = linkEl?.href ? linkEl.href.split('?')[0] : '';
        if (!senderName || !snippet || seenNames.has(senderName)) continue;
        seenNames.add(senderName);
        // Skip messages whose latest snippet is from ourselves ("You: ...")
        if (/^you\s*:/i.test(snippet)) continue;
        replies.push({ senderName, profileUrl, text: snippet });
      }
      return { ok: true, replies };
    } catch (err) {
      return { ok: false, error: err?.message || 'Could not scan LinkedIn inbox', replies: [] };
    }
  };
})();
