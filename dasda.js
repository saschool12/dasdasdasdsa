// ==UserScript==
// @name         Quizizz Bypass (OpenAI, UI Intact)
// @version      35.0
// @description  Solve Quizizz questions using OpenAI GPT-4o API, UI preserved.
// @author       mzzvxm
// @match        https://wayground.com/join/game/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // ----------------------------- API KEYS -----------------------------
    const OPENAI_API_KEYS = [
        "YOUR_KEY_1",
        "YOUR_KEY_2",
        "YOUR_KEY_3"
    ];
    let currentApiKeyIndex = 0;
    let lastAiResponse = '';

    // ------------------------- WAIT FOR ELEMENT -------------------------
    function waitForElement(selector, all = false, timeout = 5000) {
        return new Promise((resolve, reject) => {
            const startTime = Date.now();
            const interval = setInterval(() => {
                const elements = all ? document.querySelectorAll(selector) : document.querySelector(selector);
                if ((all && elements.length > 0) || (!all && elements)) {
                    clearInterval(interval);
                    resolve(elements);
                } else if (Date.now() - startTime > timeout) {
                    clearInterval(interval);
                    reject(new Error(`Element(s) "${selector}" not found after ${timeout / 1000}s.`));
                }
            }, 100);
        });
    }

    // ------------------------- IMAGE TO BASE64 -------------------------
    async function imageUrlToBase64(url) {
        try {
            const r = await fetch(url);
            const b = await r.blob();
            return new Promise(res => {
                const reader = new FileReader();
                reader.onloadend = () => res(reader.result);
                reader.readAsDataURL(b);
            });
        } catch (e) {
            console.error("Error converting image:", e);
            return null;
        }
    }

    // ------------------------- FETCH WITH TIMEOUT -------------------------
    async function fetchWithTimeout(resource, options = {}, timeout = 15000) {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeout);
        try {
            const response = await fetch(resource, { ...options, signal: controller.signal });
            clearTimeout(id);
            return response;
        } catch (error) {
            clearTimeout(id);
            if (error.name === 'AbortError') throw new Error('Request timed out.');
            throw error;
        }
    }

    // ------------------------- AI RESPONSE -------------------------
    async function getAIResponse(quizData) {
        lastAiResponse = '';
        const viewResponseBtn = document.getElementById('view-raw-response-btn');
        if (viewResponseBtn) viewResponseBtn.style.display = 'none';

        const API_URL = "https://api.openai.com/v1/chat/completions";
        const model = "gpt-4o-mini";

        for (let i = 0; i < OPENAI_API_KEYS.length; i++) {
            const currentKey = OPENAI_API_KEYS[currentApiKeyIndex];
            if (!currentKey || currentKey.includes("YOUR_") || currentKey.length < 30) {
                console.warn(`API Key #${currentApiKeyIndex + 1} invalid. Skipping...`);
                currentApiKeyIndex = (currentApiKeyIndex + 1) % OPENAI_API_KEYS.length;
                continue;
            }

            let instructionPrompt = "", formattedOptions = "";
            switch (quizData.questionType) {
                case 'single_choice':
                    instructionPrompt = "Answer ONLY with the exact correct option text.";
                    formattedOptions = "OPTIONS:\n" + quizData.options.map(o => `- ${o.text}`).join('\n');
                    break;
                case 'multiple_choice':
                    instructionPrompt = "List ALL correct options, one per line.";
                    formattedOptions = "OPTIONS:\n" + quizData.options.map(o => `- ${o.text}`).join('\n');
                    break;
                case 'open_ended':
                    instructionPrompt = "Answer only with the correct word or short phrase.";
                    break;
                default:
                    instructionPrompt = "Answer the question correctly.";
            }

            const textPrompt = `${instructionPrompt}\n\nQUESTION: ${quizData.questionText}\n${formattedOptions}`;

            try {
                const response = await fetchWithTimeout(API_URL, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${currentKey}`
                    },
                    body: JSON.stringify({
                        model,
                        messages: [
                            { role: "system", content: "You are an assistant that solves quiz questions quickly and accurately." },
                            { role: "user", content: textPrompt }
                        ]
                    })
                });

                if (response.ok) {
                    const data = await response.json();
                    const aiResponseText = data.choices[0].message.content.trim();
                    console.log(`✅ Success with Key #${currentApiKeyIndex + 1}`);
                    lastAiResponse = aiResponseText;
                    return aiResponseText;
                } else {
                    const err = await response.json();
                    console.warn(`❌ Error with Key #${currentApiKeyIndex + 1}: ${err.error?.message || response.status}`);
                }
            } catch (error) {
                console.warn(`⚠️ Failed with Key #${currentApiKeyIndex + 1}: ${error.message}`);
            }

            currentApiKeyIndex = (currentApiKeyIndex + 1) % OPENAI_API_KEYS.length;
        }

        alert("All API keys failed. Check your keys at https://platform.openai.com/api-keys");
        return null;
    }

    // ------------------------- QUIZ DATA EXTRACTION -------------------------
    async function extractQuizData() {
        const questionElement = document.querySelector('.question-text');
        const optionsElements = document.querySelectorAll('.answer-text');
        if (!questionElement || !optionsElements) return null;

        return {
            questionText: questionElement.innerText.trim(),
            questionType: optionsElements.length > 1 ? 'single_choice' : 'open_ended',
            options: Array.from(optionsElements).map(el => ({ text: el.innerText.trim(), element: el }))
        };
    }

    // ------------------------- ANSWER ACTION -------------------------
    async function solveQuestion() {
        const quizData = await extractQuizData();
        if (!quizData) return;

        const aiAnswer = await getAIResponse(quizData);
        if (!aiAnswer) return;

        const answers = aiAnswer.split(/\n/).map(a => a.trim()).filter(Boolean);

        quizData.options.forEach(opt => {
            if (answers.includes(opt.text)) opt.element.click();
        });
    }

    // ------------------------- UI PANEL -------------------------
    function createFloatingPanel() {
        const panel = document.createElement('div');
        panel.id = 'quiz-bypass-panel';
        panel.style.position = 'fixed';
        panel.style.top = '20px';
        panel.style.right = '20px';
        panel.style.backgroundColor = '#222';
        panel.style.color = '#fff';
        panel.style.padding = '10px';
        panel.style.borderRadius = '8px';
        panel.style.zIndex = 9999;
        panel.style.fontFamily = 'Arial, sans-serif';
        panel.style.width = '200px';
        panel.style.textAlign = 'center';
        panel.innerHTML = `
            <b>Quiz Bypass</b><br>
            <button id="solve-btn" style="margin-top:5px;">Solve Q</button>
            <button id="show-response-btn" style="margin-top:5px;">Show AI</button>
            <div id="ai-response" style="margin-top:5px;font-size:12px;display:none;"></div>
        `;
        document.body.appendChild(panel);

        document.getElementById('solve-btn').onclick = solveQuestion;
        document.getElementById('show-response-btn').onclick = () => {
            const res = document.getElementById('ai-response');
            res.style.display = res.style.display === 'none' ? 'block' : 'none';
            res.innerText = lastAiResponse;
        };
    }

    // ------------------------- INIT -------------------------
    window.addEventListener('load', () => {
        createFloatingPanel();
    });

})();
