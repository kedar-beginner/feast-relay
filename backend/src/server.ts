import "dotenv/config";
import app from "./app.js";

const PORT = Number(process.env.PORT ?? 3000);

app.listen(PORT, () => {
    console.log(`FeastRelay API running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
});