
import express from "express";

import {
  registerUser,
  loginUser,
  getProfile,
} from "../controllers/authController";
import { protect } from "../middleware/authMiddleware";

const router = express.Router();

// Registration API
router.post("/register", registerUser);

// Login API
router.post("/login", loginUser);

// Current user's profile
router.get("/profile", protect, getProfile);

export default router;
