const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/collabcode';
mongoose.connect(MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
    .then(() => console.log('Connected to MongoDB'))
    .catch(err => console.error('MongoDB connection error:', err));

// Import models
const User = require('./models/User');
const Room = require('./models/Room');

// Import middleware
const authenticateToken = require('./middleware/auth');

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET;

// Routes
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Validation
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Check if user exists
        const existingUser = await User.findOne({ $or: [{ email }, { username }] });
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const user = new User({ username, email, password: hashedPassword });
        await user.save();

        // Generate token
        const token = jwt.sign({ userId: user._id }, JWT_SECRET);

        res.status(201).json({
            token,
            userId: user._id,
            username,
            message: 'User created successfully'
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validation
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find user
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        // Check password
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(400).json({ error: 'Invalid credentials' });
        }

        // Generate token
        const token = jwt.sign({ userId: user._id }, JWT_SECRET);

        res.json({
            token,
            userId: user._id,
            username: user.username,
            message: 'Login successful'
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/rooms', authenticateToken, async (req, res) => {
    try {
        const { name } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Room name is required' });
        }

        const room = new Room({
            name,
            createdBy: req.user.userId
        });

        await room.save();
        await room.populate('createdBy', 'username');

        res.status(201).json({
            message: 'Room created successfully',
            room
        });
    } catch (error) {
        console.error('Room creation error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/api/rooms/:id', authenticateToken, async (req, res) => {
    try {
        const room = await Room.findById(req.params.id)
            .populate('createdBy', 'username')
            .populate('users.userId', 'username');

        if (!room) {
            return res.status(404).json({ error: 'Room not found' });
        }

        res.json(room);
    } catch (error) {
        console.error('Room fetch error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Socket.io for real-time collaboration
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-room', async (data) => {
        try {
            const { roomId, userId, username } = data;
            socket.join(roomId);

            // Add user to room in database
            await Room.findByIdAndUpdate(roomId, {
                $push: {
                    users: { userId, socketId: socket.id, username }
                }
            });

            // Notify other users in the room
            socket.to(roomId).emit('user-joined', { userId, username, socketId: socket.id });

            // Send current room code to the new user
            const room = await Room.findById(roomId);
            socket.emit('code-update', { code: room.code, userId: 'system' });

            console.log(`User ${username} joined room ${roomId}`);
        } catch (error) {
            console.error('Error joining room:', error);
        }
    });

    socket.on('code-change', async (data) => {
        try {
            const { roomId, code } = data;

            // Update room code in database
            await Room.findByIdAndUpdate(roomId, { code });

            // Broadcast changes to other users in the room
            socket.to(roomId).emit('code-update', { code, userId: socket.id });
        } catch (error) {
            console.error('Error updating code:', error);
        }
    });

    socket.on('disconnect', async () => {
        try {
            console.log('User disconnected:', socket.id);

            // Remove user from all rooms
            await Room.updateMany(
                { 'users.socketId': socket.id },
                { $pull: { users: { socketId: socket.id } } }
            );
        } catch (error) {
            console.error('Error handling disconnect:', error);
        }
    });
});

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});