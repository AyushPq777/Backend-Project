// DOM Elements
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const logoutBtn = document.getElementById('logoutBtn');
const userInfo = document.getElementById('userInfo');
const usernameSpan = document.getElementById('username');
const createRoomBtn = document.getElementById('createRoomBtn');
const demoSection = document.getElementById('demoSection');
const authSection = document.getElementById('authSection');
const authTitle = document.getElementById('authTitle');
const authForm = document.getElementById('authForm');
const usernameField = document.getElementById('usernameField');
const authSwitch = document.getElementById('authSwitch');
const switchAuth = document.getElementById('switchAuth');
const editor = document.getElementById('editor');
const output = document.getElementById('output');
const runCodeBtn = document.getElementById('runCodeBtn');
const languageSelector = document.getElementById('languageSelector');
const editorTitle = document.getElementById('editorTitle');
const usersCount = document.getElementById('usersCount');

// State
let isLoginMode = true;
let currentUser = null;
let token = null;
let socket = null;
let currentRoom = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Check if user is logged in
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');

    if (savedToken && savedUser) {
        token = savedToken;
        currentUser = JSON.parse(savedUser);
        updateUIAfterAuth();
    }

    // Set up event listeners
    setupEventListeners();
});

function setupEventListeners() {
    loginBtn.addEventListener('click', () => showAuthForm(true));
    registerBtn.addEventListener('click', () => showAuthForm(false));
    logoutBtn.addEventListener('click', logout);
    createRoomBtn.addEventListener('click', createRoom);
    authForm.addEventListener('submit', handleAuthSubmit);
    switchAuth.addEventListener('click', toggleAuthMode);
    runCodeBtn.addEventListener('click', runCode);
    languageSelector.addEventListener('change', updateEditorLanguage);
    editor.addEventListener('input', debounce(handleCodeChange, 500));
}

function showAuthForm(isLogin) {
    isLoginMode = isLogin;
    authTitle.textContent = isLogin ? 'Sign In' : 'Sign Up';
    usernameField.classList.toggle('hidden', isLogin);
    authSwitch.innerHTML = isLogin ?
        "Don't have an account? <a href='#' id='switchAuth'>Sign up</a>" :
        "Already have an account? <a href='#' id='switchAuth'>Sign in</a>";
    authSection.classList.remove('hidden');
    switchAuth.addEventListener('click', toggleAuthMode);
}

function toggleAuthMode(e) {
    e.preventDefault();
    showAuthForm(!isLoginMode);
}

async function handleAuthSubmit(e) {
    e.preventDefault();

    const email = document.getElementById('emailInput').value;
    const password = document.getElementById('passwordInput').value;
    const username = isLoginMode ? null : document.getElementById('usernameInput').value;

    try {
        const endpoint = isLoginMode ? '/api/login' : '/api/register';
        const body = isLoginMode ? { email, password } : { username, email, password };

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error);
        }

        // Save token and user info
        token = data.token;
        currentUser = {
            id: data.userId,
            username: data.username
        };

        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(currentUser));

        updateUIAfterAuth();
        authSection.classList.add('hidden');

        alert(data.message);
    } catch (error) {
        alert('Error: ' + error.message);
    }
}

function updateUIAfterAuth() {
    loginBtn.classList.add('hidden');
    registerBtn.classList.add('hidden');
    userInfo.classList.remove('hidden');
    usernameSpan.textContent = currentUser.username;
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    token = null;
    currentUser = null;

    loginBtn.classList.remove('hidden');
    registerBtn.classList.remove('hidden');
    userInfo.classList.add('hidden');
    demoSection.classList.add('hidden');

    if (socket) {
        socket.disconnect();
        socket = null;
    }
}

async function createRoom() {
    try {
        const roomName = prompt('Enter a name for your new room:');
        if (!roomName) return;

        const response = await fetch('/api/rooms', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ name: roomName })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error);
        }

        currentRoom = data.room;
        demoSection.classList.remove('hidden');
        initializeSocket();

        alert('Room created successfully! Share the room ID with others: ' + currentRoom._id);
    } catch (error) {
        alert('Error creating room: ' + error.message);
    }
}

function initializeSocket() {
    socket = io();

    socket.on('connect', () => {
        console.log('Connected to server');

        // Join the room
        socket.emit('join-room', {
            roomId: currentRoom._id,
            userId: currentUser.id,
            username: currentUser.username
        });
    });

    socket.on('code-update', (data) => {
        // Update editor content if change came from another user
        if (data.userId !== socket.id) {
            editor.value = data.code;
        }
    });

    socket.on('user-joined', (data) => {
        console.log('User joined:', data.username);
        updateOnlineUsersCount(1); // Increment count
    });

    socket.on('user-left', (data) => {
        console.log('User left:', data.username);
        updateOnlineUsersCount(-1); // Decrement count
    });

    socket.on('disconnect', () => {
        console.log('Disconnected from server');
    });
}

function handleCodeChange() {
    if (socket && currentRoom) {
        socket.emit('code-change', {
            roomId: currentRoom._id,
            code: editor.value
        });
    }
}

function runCode() {
    try {
        // Clear previous output
        output.textContent = '';

        // Capture console.log outputs
        const originalConsoleLog = console.log;
        let logContents = '';

        console.log = function () {
            for (let i = 0; i < arguments.length; i++) {
                logContents += arguments[i] + ' ';
            }
            logContents += '\n';
        };

        // Execute the code based on language
        const language = languageSelector.value;
        let code = editor.value;

        if (language === 'python') {
            // For Python, we would normally send to a backend interpreter
            // This is just a frontend simulation
            code = code.replace(/print\((.*)\)/g, 'console.log($1)');
        }

        // Execute the code
        eval(code);

        // Restore console.log
        console.log = originalConsoleLog;

        // Display the output
        output.textContent = logContents || 'Code executed successfully (no output)';
    } catch (error) {
        output.textContent = 'Error: ' + error.message;
    }
}

function updateEditorLanguage() {
    const language = languageSelector.value;
    editorTitle.textContent = language.charAt(0).toUpperCase() + language.slice(1) + ' Editor';

    // Set sample code based on language
    switch (language) {
        case 'javascript':
            editor.value = '// Welcome to CollabCode!\n// JavaScript example\n\nfunction greeting() {\n  console.log("Hello, Collaborative World!");\n}\n\ngreeting();';
            break;
        case 'python':
            editor.value = '# Welcome to CollabCode!\n# Python example\n\ndef greeting():\n    print("Hello, Collaborative World!")\n\ngreeting()';
            break;
        case 'java':
            editor.value = '// Welcome to CollabCode!\n// Java example\n\nclass Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Collaborative World!");\n    }\n}';
            break;
        case 'cpp':
            editor.value = '// Welcome to CollabCode!\n// C++ example\n\n#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, Collaborative World!" << endl;\n    return 0;\n}';
            break;
        case 'html':
            editor.value = '<!DOCTYPE html>\n<html>\n<head>\n    <title>Welcome to CollabCode!</title>\n</head>\n<body>\n    <h1>Hello, Collaborative World!</h1>\n</body>\n</html>';
            break;
        case 'css':
            editor.value = '/* Welcome to CollabCode! */\n/* CSS example */\n\nbody {\n    background-color: #f0f0f0;\n    font-family: Arial, sans-serif;\n}\n\nh1 {\n    color: #4CAF50;\n}';
            break;
    }

    runCode();
}

function updateOnlineUsersCount(change) {
    const currentCount = parseInt(usersCount.textContent) || 1;
    const newCount = Math.max(1, currentCount + change);
    usersCount.textContent = `${newCount} user${newCount !== 1 ? 's' : ''} online`;
}

// Utility function
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}