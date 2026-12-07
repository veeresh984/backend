
import express from "express";

import {
  createAppointment,
  getAppointments,
  getAppointmentById,
  getAvailableSlots,
  updateAppointment,
  cancelAppointment,
} from "../controllers/appointmentController";

import { protect } from "../middleware/authMiddleware";

const router = express.Router();

// All appointment routes require login
router.use(protect);

router.post("/", createAppointment);
router.get("/", getAppointments);
router.get("/available-slots", getAvailableSlots);
router.get("/:id", getAppointmentById);
router.put("/:id", updateAppointment);
router.patch("/:id/cancel", cancelAppointment);

export default router;
