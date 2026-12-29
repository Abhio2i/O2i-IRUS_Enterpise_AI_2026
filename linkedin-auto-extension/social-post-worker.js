(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

  const visibleButtons = (root = document) =>
    queryAllDeep('button, a[role="button"], [role="button"]', root).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
    });

  const normText = (el) => ((el.innerText || el.textContent || el.getAttribute('aria-label') || '') + '').trim();

  const insertIntoEditable = (el, text) => {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
      const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ' ' }));
      return;
    }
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
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ' ' }));
  };

  const dataUrlToPngFile = async (dataUrl, fileName = 'blog-cover.png') => {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    try {
      const res = await fetch(dataUrl);
      const rawBlob = await res.blob();
      if (rawBlob.type && rawBlob.type.startsWith('image/') && !rawBlob.type.includes('svg')) {
        const ext = rawBlob.type.includes('jpeg') ? 'jpg' : (rawBlob.type.includes('webp') ? 'webp' : 'png');
        return new File([rawBlob], `blog-cover.${ext}`, { type: rawBlob.type });
      }
      // Convert SVG or generic image to PNG via canvas so LinkedIn composer accepts it
      const img = new Image();
      img.decoding = 'async';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });
      const w = img.naturalWidth || 1200;
      const h = img.naturalHeight || 630;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      return pngBlob ? new File([pngBlob], fileName, { type: 'image/png' }) : null;
    } catch {
      return null;
    }
  };

  const attachCoverToLinkedIn = async (dialogScope, editor, coverDataUrl) => {
    const file = await dataUrlToPngFile(coverDataUrl);
    if (!file) return false;
    try {
      let fileInput = queryAllDeep('input[type="file"][accept*="image" i], input[type="file"]', dialogScope)[0];
      if (!fileInput) {
        const mediaBtn = visibleButtons(dialogScope).find((b) => {
          const t = normText(b).toLowerCase();
          return t.includes('add media') || t.includes('add a photo') || t === 'media';
        });
        if (mediaBtn) {
          mediaBtn.click();
          await sleep(800);
          fileInput = queryAllDeep('input[type="file"][accept*="image" i], input[type="file"]', document)[0];
        }
      }
      if (fileInput) {
        const dt = new DataTransfer();
        dt.items.add(file);
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('input', { bubbles: true }));
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(2200);
        const nextBtn = visibleButtons(document).find((b) => {
          const t = normText(b).toLowerCase();
          return (t === 'next' || t === 'done') && b.closest('[role="dialog"]');
        });
        if (nextBtn) {
          nextBtn.click();
          await sleep(1200);
        }
        return true;
      }
      // Fallback: paste image directly into LinkedIn editor
      const dt = new DataTransfer();
      dt.items.add(file);
      const pasteEvt = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
      editor.dispatchEvent(pasteEvt);
      await sleep(1800);
      return true;
    } catch {
      return false;
    }
  };

  window.__o2iPostLinkedInFeed = async ({ text, coverDataUrl }) => {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('/login') || path.includes('/authwall') || path.includes('/checkpoint') || path.includes('/uas/')) {
      return { success: false, errorMessage: 'LinkedIn login required in Chrome.' };
    }

    const findComposerEditor = () => {
      const selectors = [
        '[role="dialog"] .ql-editor[contenteditable="true"]',
        '[role="dialog"] [role="textbox"][contenteditable="true"]',
        '.share-creation-state__text-editor .ql-editor',
        '.editor-content .ql-editor[contenteditable="true"]',
        '[contenteditable="true"][aria-label*="share" i]',
        '[contenteditable="true"][aria-label*="create a post" i]',
      ];
      for (const sel of selectors) {
        const match = queryAllDeep(sel).find((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 20;
        });
        if (match) return match;
      }
      return null;
    };

    let editor = await waitFor(findComposerEditor, 3500);
    if (!editor) {
      const startBtn = await waitFor(() => {
        const direct = document.querySelector('button.share-box-feed-entry__trigger');
        if (direct && direct.getBoundingClientRect().height > 0) return direct;
        return visibleButtons().find((b) => {
          const t = normText(b).toLowerCase();
          return t === 'start a post' || t.startsWith('start a post');
        });
      }, 9000);

      if (!startBtn) {
        return { success: false, errorMessage: 'Could not find "Start a post" button on LinkedIn feed.' };
      }
      startBtn.click();
      editor = await waitFor(findComposerEditor, 8000);
    }

    if (!editor) {
      return { success: false, errorMessage: 'LinkedIn post composer dialog did not open.' };
    }

    insertIntoEditable(editor, text || '');
    await sleep(1200);

    const dialogScope = editor.closest('[role="dialog"]') || document;
    if (coverDataUrl) {
      await attachCoverToLinkedIn(dialogScope, editor, coverDataUrl);
    }
    const postBtn = await waitFor(() => {
      const primary = queryAllDeep('button.share-actions__primary-action', dialogScope)
        .find((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.getBoundingClientRect().height > 0);
      if (primary) return primary;
      return visibleButtons(dialogScope).find((b) => {
        const t = normText(b).toLowerCase();
        return t === 'post' && !b.closest('[aria-label*="menu" i]');
      });
    }, 8000);

    if (!postBtn) {
      return { success: false, errorMessage: 'LinkedIn "Post" submit button did not become active.' };
    }

    postBtn.click();

    // Wait for modal dismissal or toast notification
    const posted = await waitFor(() => {
      const stillOpen = findComposerEditor();
      const toastLink = document.querySelector('a[href*="/feed/update/"]');
      if (!stillOpen || toastLink) return { done: true, url: toastLink ? toastLink.href : '' };
      return null;
    }, 10000);

    await sleep(1200);
    if (!posted) {
      return { success: false, errorMessage: 'Clicked Post on LinkedIn, but composer did not close within 10s.' };
    }
    return {
      success: true,
      postUrl: posted.url || 'https://www.linkedin.com/feed/',
    };
  };

  window.__o2iPostReddit = async ({ title, text, subreddit }) => {
    const hrefLower = window.location.href.toLowerCase();
    const loginEl = document.querySelector('form#login-form, .login-form-side input[name="user"]');
    if (hrefLower.includes('/login') || loginEl) {
      return { success: false, errorMessage: 'Reddit login required in Chrome (open reddit.com and sign in first).' };
    }

    // Never bypass CAPTCHA or anti-bot gates
    const captchaEl = queryAllDeep('iframe[src*="recaptcha"], iframe[src*="turnstile"], .g-recaptcha').find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (captchaEl) {
      return { success: false, errorMessage: 'Reddit prompted CAPTCHA verification; please submit once manually in Reddit.' };
    }

    // Ensure text post tab on old.reddit.com/submit
    const textTab = document.querySelector('a.text-button, li.text-button a, [href="#text"]');
    const titleInput = await waitFor(() => document.querySelector('textarea[name="title"], input[name="title"]'), 8000);
    if (!titleInput) {
      return { success: false, errorMessage: 'Reddit submit form did not load (check login on reddit.com).' };
    }
    if (textTab && !document.querySelector('textarea[name="text"]')) {
      textTab.click();
      await sleep(500);
    }

    const bodyInput = await waitFor(() => document.querySelector('textarea[name="text"]'), 4000);
    if (!bodyInput) {
      return { success: false, errorMessage: 'Reddit text post editor did not appear.' };
    }

    let targetSr = (subreddit || '').trim().replace(/^\/?r\//i, '');
    if (!targetSr) {
      const userLink = document.querySelector('#header-bottom-right .user a, span.user a');
      const uname = (userLink?.textContent || '').trim();
      if (uname && !uname.toLowerCase().includes('log in') && !uname.toLowerCase().includes('sign in')) {
        targetSr = 'u_' + uname;
      }
    }

    if (!targetSr) {
      return { success: false, errorMessage: 'Could not determine Reddit profile/subreddit (sign in to reddit.com or enter subreddit).' };
    }

    insertIntoEditable(titleInput, (title || '').slice(0, 290));
    await sleep(250);
    insertIntoEditable(bodyInput, text || '');
    await sleep(250);

    // Select profile radio if old.reddit renders profile vs subreddit toggle
    const profileRadio = targetSr.toLowerCase().startsWith('u_')
      ? document.querySelector('input[type="radio"][name="submit_to"][value="profile"], input#user-radio')
      : null;
    if (profileRadio) {
      profileRadio.click();
      await sleep(200);
    }

    const srInput = document.querySelector('#sr-autocomplete, input[name="sr"]');
    if (srInput && (!profileRadio || srInput.offsetParent !== null)) {
      insertIntoEditable(srInput, targetSr);
      srInput.dispatchEvent(new Event('blur', { bubbles: true }));
    }

    await sleep(600);

    // Re-check CAPTCHA before submitting
    const captchaAfter = queryAllDeep('iframe[src*="recaptcha"], .g-recaptcha').find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (captchaAfter) {
      return { success: false, errorMessage: 'Reddit requires manual CAPTCHA verification before publishing.' };
    }

    const submitBtn = document.querySelector('button[name="submit"], button.btn[type="submit"]');
    if (!submitBtn) {
      return { success: false, errorMessage: 'Reddit Submit button not found.' };
    }
    submitBtn.click();

    // Wait for redirect to /comments/ OR inline validation error
    const outcome = await waitFor(() => {
      if (window.location.pathname.includes('/comments/')) {
        const cleanUrl = window.location.href.replace('https://old.reddit.com', 'https://www.reddit.com');
        return { success: true, postUrl: cleanUrl };
      }
      const errEls = Array.from(document.querySelectorAll('.status.error, span.error'))
        .filter((el) => el.getBoundingClientRect().height > 0 && (el.textContent || '').trim().length > 0);
      if (errEls.length > 0) {
        return { success: false, errorMessage: 'Reddit error: ' + errEls.map((e) => e.textContent.trim()).join('; ') };
      }
      return null;
    }, 10000);

    if (!outcome) {
      return { success: false, errorMessage: 'Reddit submit did not redirect cleanly (check subreddit rules or rate limits).' };
    }
    return outcome;
  };
})();
