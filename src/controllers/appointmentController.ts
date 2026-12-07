
import { NextFunction, Request, Response } from "express";
import Appointment from "../models/Appointment";
import { appointmentSchedule } from "../config/appointmentSchedule";
import {
  getZonedDateTime,
  parseDateOnly,
} from "../utils/appointmentTime";

const appointmentStatuses = [
  "pending",
  "confirmed",
  "cancelled",
  "completed",
] as const;

type AppointmentInput = {
  title: string;
  date: Date;
  time: string;
};

const getTimeInMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const isWorkingDay = (day: number): boolean =>
  appointmentSchedule.workingDays.some((workingDay) => workingDay === day);

const isScheduledSlot = (date: string, time: string): boolean => {
  const appointmentDate = parseDateOnly(date);
  if (
    !appointmentDate ||
    !isWorkingDay(appointmentDate.getUTCDay())
  ) {
    return false;
  }

  const start = getTimeInMinutes(appointmentSchedule.openingTime);
  const end = getTimeInMinutes(appointmentSchedule.closingTime);
  const requested = getTimeInMinutes(time);

  return (
    requested >= start &&
    requested + appointmentSchedule.slotMinutes <= end &&
    (requested - start) % appointmentSchedule.slotMinutes === 0
  );
};

const getScheduledSlots = (): string[] => {
  const start = getTimeInMinutes(appointmentSchedule.openingTime);
  const end = getTimeInMinutes(appointmentSchedule.closingTime);
  const slots: string[] = [];

  for (
    let minute = start;
    minute + appointmentSchedule.slotMinutes <= end;
    minute += appointmentSchedule.slotMinutes
  ) {
    const hours = Math.floor(minute / 60).toString().padStart(2, "0");
    const minutes = (minute % 60).toString().padStart(2, "0");
    slots.push(`${hours}:${minutes}`);
  }

  return slots;
};

const parseAppointmentInput = (
  body: unknown
): { input?: AppointmentInput; error?: string } => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Appointment details are required" };
  }

  const fields = body as Record<string, unknown>;
  const { title, date, time } = fields;

  if (
    typeof title !== "string" ||
    !title.trim() ||
    typeof date !== "string" ||
    typeof time !== "string" ||
    !time.trim()
  ) {
    return { error: "Title, date, and time are required" };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Date must use the YYYY-MM-DD format" };
  }

  const appointmentDate = parseDateOnly(date);
  if (!appointmentDate) {
    return { error: "Invalid appointment date" };
  }

  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!timeMatch) {
    return { error: "Time must use the HH:mm format" };
  }

  if (!isScheduledSlot(date, time)) {
    return {
      error: "Appointment time is not within the available booking schedule",
    };
  }

  const requestedDateTime = getZonedDateTime(
    date,
    time,
    appointmentSchedule.timezone
  );
  if (!requestedDateTime) {
    return { error: "Appointment date and time are invalid" };
  }

  if (requestedDateTime.getTime() <= Date.now()) {
    return { error: "Cannot book appointments in the past" };
  }

  return {
    input: {
      title: title.trim(),
      date: appointmentDate,
      time,
    },
  };
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const parsePositiveInteger = (
  value: unknown,
  fallback: number
): number | undefined => {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

export const getAvailableSlots = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { date } = req.query;
    if (typeof date !== "string" || !parseDateOnly(date)) {
      return res.status(400).json({
        success: false,
        message: "A valid date in YYYY-MM-DD format is required",
      });
    }

    const appointmentDate = parseDateOnly(date);
    if (!appointmentDate) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    const candidates = isWorkingDay(appointmentDate.getUTCDay())
      ? getScheduledSlots()
      : [];
    const currentTime = Date.now();
    const futureCandidates = candidates.filter((time) => {
      const instant = getZonedDateTime(
        date,
        time,
        appointmentSchedule.timezone
      );
      return instant !== undefined && instant.getTime() > currentTime;
    });

    const occupiedAppointments =
      futureCandidates.length > 0
        ? await Appointment.find({
            date: appointmentDate,
            status: { $in: ["pending", "confirmed"] },
            time: { $in: futureCandidates },
          }).select("time")
        : [];
    const occupiedTimes = new Set(
      occupiedAppointments.map((appointment) => appointment.time)
    );

    return res.status(200).json({
      success: true,
      date,
      timezone: appointmentSchedule.timezone,
      slots: futureCandidates.filter((time) => !occupiedTimes.has(time)),
    });
  } catch (error) {
    return next(error);
  }
};

// CREATE APPOINTMENT
export const createAppointment = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const parsed = parseAppointmentInput(req.body);
    if (!parsed.input) {
      return res.status(400).json({
        success: false,
        message: parsed.error,
      });
    }

    const appointment = await Appointment.create({
      userId: req.userId,
      ...parsed.input,
    });

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      appointment,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({
        success: false,
        message: "That appointment slot is no longer available",
      });
    }

    return next(error);
  }
};

// GET ALL APPOINTMENTS
export const getAppointments = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { status, date } = req.query;
    const search = req.query.search ?? req.query.q;
    const page = parsePositiveInteger(req.query.page, 1);
    const limit = parsePositiveInteger(req.query.limit, 10);

    if (
      status !== undefined &&
      (typeof status !== "string" ||
        !appointmentStatuses.some((allowedStatus) => allowedStatus === status))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment status filter",
      });
    }

    if (date !== undefined && (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(new Date(`${date}T00:00:00.000Z`).getTime()) ||
      new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
    )) {
      return res.status(400).json({
        success: false,
        message: "Date filter must use a valid YYYY-MM-DD date",
      });
    }

    if (search !== undefined && typeof search !== "string") {
      return res.status(400).json({
        success: false,
        message: "Search filter must be a string",
      });
    }

    if (typeof search === "string" && search.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search filter cannot exceed 100 characters",
      });
    }

    if (
      page === undefined ||
      limit === undefined ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 100",
      });
    }

    const appointmentsQuery = Appointment.find({ userId: req.userId });
    const countQuery = Appointment.countDocuments({ userId: req.userId });

    if (typeof status === "string") {
      appointmentsQuery.where("status").equals(status);
      countQuery.where("status").equals(status);
    }

    if (typeof date === "string") {
      const start = new Date(`${date}T00:00:00.000Z`);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 1);
      appointmentsQuery.where("date", { $gte: start, $lt: end });
      countQuery.where("date", { $gte: start, $lt: end });
    }

    if (typeof search === "string" && search.trim()) {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchPattern = new RegExp(escapedSearch, "i");
      appointmentsQuery.where("title").regex(searchPattern);
      countQuery.where("title").regex(searchPattern);
    }

    const [appointments, total] = await Promise.all([
      appointmentsQuery
        .sort({ date: 1, time: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
      countQuery,
    ]);

    return res.status(200).json({
      success: true,
      appointments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
};

// GET SINGLE APPOINTMENT
export const getAppointmentById = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    return res.status(200).json({
      success: true,
      appointment,
    });
  } catch (error) {
    return next(error);
  }
};

// UPDATE APPOINTMENT
export const updateAppointment = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const parsed = parseAppointmentInput(req.body);
    if (!parsed.input) {
      return res.status(400).json({
        success: false,
        message: parsed.error,
      });
    }

    const appointment = await Appointment.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.userId,
        status: { $in: ["pending", "confirmed"] },
      },
      parsed.input,
      { new: true, runValidators: true }
    );

    if (!appointment) {
      const existingAppointment = await Appointment.findOne({
        _id: req.params.id,
        userId: req.userId,
      }).select("status");

      return res.status(existingAppointment ? 409 : 404).json({
        success: false,
        message: existingAppointment
          ? "Cancelled or completed appointments cannot be updated"
          : "Appointment not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Appointment updated successfully",
      appointment,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({
        success: false,
        message: "That appointment slot is no longer available",
      });
    }

    return next(error);
  }
};

// CANCEL APPOINTMENT
export const cancelAppointment = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const appointment = await Appointment.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.userId,
        status: { $in: ["pending", "confirmed"] },
      },
      { status: "cancelled" },
      { new: true }
    );

    if (!appointment) {
      const existingAppointment = await Appointment.findOne({
        _id: req.params.id,
        userId: req.userId,
      }).select("status");

      return res.status(existingAppointment ? 409 : 404).json({
        success: false,
        message: existingAppointment
          ? "Cancelled or completed appointments cannot be cancelled"
          : "Appointment not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      appointment,
    });
  } catch (error) {
    return next(error);
  }
};
