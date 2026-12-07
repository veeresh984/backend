
import mongoose, { Schema } from "mongoose";
import type { InferSchemaType } from "mongoose";

const appointmentSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
    },

    date: {
      type: Date,
      required: true,
    },

    time: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled", "completed"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

export type AppointmentRecord = InferSchemaType<typeof appointmentSchema>;

appointmentSchema.index(
  { date: 1, time: 1 },
  {
    unique: true,
    partialFilterExpression: {
      $or: [{ status: "pending" }, { status: "confirmed" }],
    },
    name: "active_appointment_slot_unique",
  }
);

const Appointment = mongoose.model<AppointmentRecord>(
  "Appointment",
  appointmentSchema
);

export default Appointment;
