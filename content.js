// content.js
(function() {
    'use strict';

    // 1. 取得 URL 中的 prompt 參數
    const params = new URLSearchParams(window.location.search);
    const promptText = params.get('prompt') || params.get('q'); // 支援 ?prompt= 或 ?q=
    const shouldAutoSend = parseBooleanParam(params.get('send')); // 支援 ?send=1 或 ?send=true

    // 如果沒有 prompt 參數，就什麼都不做
    if (!promptText) return;

    function parseBooleanParam(value) {
        if (!value) return false;
        const normalized = String(value).trim().toLowerCase();
        return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
    }

    function isElementVisible(element) {
        if (!element) return false;
        const style = window.getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function getElementText(element) {
        return (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function dispatchInputEvents(inputBox) {
        try {
            inputBox.dispatchEvent(new InputEvent('beforeinput', {
                bubbles: true,
                cancelable: true,
                inputType: 'insertText',
                data: promptText
            }));
        } catch (_) {}

        try {
            inputBox.dispatchEvent(new InputEvent('input', {
                bubbles: true,
                inputType: 'insertText',
                data: promptText
            }));
        } catch (_) {
            inputBox.dispatchEvent(new Event('input', { bubbles: true }));
        }

        inputBox.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function getSendButton() {
        const iconSelectors = [
            'mat-icon.send-button-icon[fonticon="send"]',
            'mat-icon.send-button-icon[data-mat-icon-name="send"]',
            'mat-icon.send-button-icon'
        ];

        for (const selector of iconSelectors) {
            const icons = [...document.querySelectorAll(selector)].filter(isElementVisible);
            for (const icon of icons) {
                const button = icon.closest('button, [role="button"]');
                if (button && isElementVisible(button) && !button.disabled) {
                    return button;
                }
            }
        }

        return document.querySelector(
            'button[aria-label*="Send"], button[aria-label*="发送"], button[aria-label*="傳送"], button[aria-label*="送出"]'
        );
    }

    function triggerSubmitByEnter(inputBox) {
        if (!inputBox) return false;
        if (!getElementText(inputBox)) return false;

        inputBox.focus();
        const keyOptions = { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true, cancelable: true };
        inputBox.dispatchEvent(new KeyboardEvent('keydown', keyOptions));
        inputBox.dispatchEvent(new KeyboardEvent('keypress', keyOptions));
        inputBox.dispatchEvent(new KeyboardEvent('keyup', keyOptions));
        return true;
    }

    // 2. 定義尋找並填入輸入框的函式
    function fillGeminiInput() {
        // Gemini 的輸入框通常是一個 contenteditable 的 div
        // 選取器：role="textbox" 且 contenteditable="true"
        const inputBox =
            document.querySelector('div[contenteditable="true"][role="textbox"]') ||
            document.querySelector('div[contenteditable="true"][aria-label*="Gemini"]') ||
            document.querySelector('rich-textarea div[contenteditable="true"]');

        console.log(inputBox);
        if (inputBox && isElementVisible(inputBox)) {
            // 確保輸入框已準備好 (有時候元素存在但尚未綁定事件)
            // 先聚焦
            inputBox.focus();

            // 設定內容
            // Gemini 的編輯器通常會把文字包在 <p> 標籤內，但直接純文字通常也能運作
            // 為了保險，我們先清空再填入
            inputBox.textContent = promptText;
            dispatchInputEvents(inputBox);
            console.log('Gemini Prompt Prefill: 成功填入文字');
            return inputBox;
        }
        return null;
    }

    // 3. 嘗試執行
    // 由於 Gemini 是 SPA (單頁應用)，載入速度不一，我們使用輪詢 (Polling) 直到找到輸入框
    let attempts = 0;
    const maxAttempts = 40; // 最多嘗試 20 秒 (40 * 500ms)
    const enterFallbackDelayMs = 2000;
    let filledInputBox = null;
    let filledAt = 0;
    let autoSendDone = !shouldAutoSend;
    let enterFallbackTriggered = false;

    const intervalId = setInterval(() => {
        attempts++;

        if (!filledInputBox) {
            filledInputBox = fillGeminiInput();
            if (filledInputBox) {
                filledAt = Date.now();
                if (!shouldAutoSend) {
                    clearInterval(intervalId);
                    return;
                }
            }
        }

        if (filledInputBox && shouldAutoSend && !autoSendDone) {
            const sendButton = getSendButton();
            if (sendButton && !sendButton.disabled) {
                sendButton.click();
                autoSendDone = true;
                clearInterval(intervalId);
                return;
            }

            if (!enterFallbackTriggered && Date.now() - filledAt >= enterFallbackDelayMs) {
                const submitted = triggerSubmitByEnter(filledInputBox);
                if (submitted) {
                    enterFallbackTriggered = true;
                    autoSendDone = true;
                    clearInterval(intervalId);
                    return;
                }
            }
        }

        if (attempts >= maxAttempts) {
            clearInterval(intervalId);
        }
    }, 500); // 每 0.5 秒檢查一次

})();
