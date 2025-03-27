// Initialize speech recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = new SpeechRecognition();
recognition.continuous = true;
recognition.interimResults = false;

// Initialize speech synthesis
const synth = window.speechSynthesis;

// DOM elements
const chatBox = document.getElementById('chatBox');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const stopSpeechBtn = document.getElementById('stopSpeechBtn');
const status = document.getElementById('status');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');

// Load environment variables
require('dotenv').config();

// OpenRouter API configuration
const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_KEY = process.env.OPENROUTER_API_KEY || '';
const SITE_URL = 'https://github.com';
const SITE_NAME = 'Voice Assistant';

// Store conversation history
let messageHistory = [];

function addMessage(text, isUser = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user-message' : 'bot-message'}`;
    messageDiv.textContent = text;
    chatBox.appendChild(messageDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
}

async function getResponse(input) {
    try {
        // Add user message to history
        messageHistory.push({ role: 'user', content: input });

        // Prepare the API request
        const requestBody = {
            model: 'deepseek/deepseek-chat-v3-0324:free',
            messages: messageHistory,
            max_tokens: 2000,
            temperature: 0.7,
            stream: false
        };

        console.log('Sending request:', {
            url: API_URL,
            messages: messageHistory
        });

        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`,
                'HTTP-Referer': SITE_URL,
                'X-Title': SITE_NAME
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('OpenRouter API Error:', {
                status: response.status,
                statusText: response.statusText,
                error: errorData,
                requestBody: requestBody
            });
            let errorMessage = 'API request failed';
            if (response.status === 401) {
                errorMessage = 'Invalid API key or authentication failed';
            } else if (response.status === 429) {
                errorMessage = 'Rate limit exceeded. Please try again later';
            } else if (response.status === 500) {
                errorMessage = 'OpenRouter API server error. Please try again later';
            }
            throw new Error(`${errorMessage} (Status ${response.status}): ${errorData.error?.message || response.statusText}`)
        }

        const data = await response.json();
        const responseText = data.choices[0].message.content;

        // Update conversation history
        messageHistory.push({ role: 'assistant', content: responseText });

        // Keep history size manageable
        if (messageHistory.length > 10) {
            messageHistory = messageHistory.slice(-10);
        }

        return responseText;
    } catch (error) {
        console.error('Error in getResponse:', error);
        const errorMessage = error.message || 'An unexpected error occurred';
        status.textContent = `Error: ${errorMessage}`;
        return 'I apologize, but I encountered an error. Please check the console for details and try again.';
    }
}

function speak(text) {
    const utterance = new SpeechSynthesisUtterance(text);
    synth.speak(utterance);
    stopSpeechBtn.disabled = false;

    utterance.onend = () => {
        stopSpeechBtn.disabled = true;
    };
}

stopSpeechBtn.addEventListener('click', () => {
    synth.cancel();
    stopSpeechBtn.disabled = true;
});


recognition.onresult = async (event) => {
    const last = event.results.length - 1;
    const text = event.results[last][0].transcript;
    addMessage(text, true);

    // Get and speak response using DeepSeek API
    const response = await getResponse(text);
    addMessage(response, false);
    speak(response);
};

recognition.onerror = (event) => {
    status.textContent = 'Error occurred in recognition: ' + event.error;
};

startBtn.addEventListener('click', () => {
    recognition.start();
    startBtn.disabled = true;
    stopBtn.disabled = false;
    status.textContent = 'Listening...';
});

stopBtn.addEventListener('click', () => {
    recognition.stop();
    startBtn.disabled = false;
    stopBtn.disabled = true;
    status.textContent = 'Click \'Start Listening\' to begin or type your message';
});

// Handle text input
sendBtn.addEventListener('click', async () => {
    const text = messageInput.value.trim();
    if (text) {
        addMessage(text, true);
        messageInput.value = '';
        
        // Get and speak response
        const response = await getResponse(text);
        addMessage(response, false);
        speak(response);
    }
});

// Allow sending message with Enter key
messageInput.addEventListener('keypress', async (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendBtn.click();
    }
});