
import express from "express";
import cors from "cors";

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// First API route
app.get("/", (req, res) => {
    res.send("Welcome to Appointment Booking System!");
});

// Health check API
app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "Backend is working successfully"
    });
});

export default app;
