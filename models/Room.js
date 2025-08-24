const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 50
    },
    code: {
        type: String,
        default: '// Welcome to CollabCode!\n// Start coding together with your team\n\nfunction greeting() {\n  console.log("Hello, Collaborative World!");\n}\n\ngreeting();'
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    users: [{
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        socketId: String,
        username: String
    }],
    language: {
        type: String,
        default: 'javascript'
    }
});

module.exports = mongoose.model('Room', roomSchema);