
import "dotenv/config";
import app from "./app";
import connectDB from "./config/db";
import authRoutes from "./routes/authRoutes";
import appointmentRoutes from "./routes/appointmentRoutes";
import { errorHandler, notFound } from "./middleware/errorMiddleware";

const PORT = Number(process.env.PORT) || 8000;
const startServer = async () => {
    try {
        await connectDB();

        app.use("/api/appointments", appointmentRoutes);
        app.use("/api/auth", authRoutes);
        app.use(notFound);
        app.use(errorHandler);
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log(`http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
