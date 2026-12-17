import "dotenv/config";
import { prisma } from "./db.js";
import { app } from "./index.js"; 

const PORT = process.env.PORT || 8000;

async function startServer() {
    try {
        await prisma.$connect();
        console.log("✅ PostgreSQL connected via Prisma");
        
        app.listen(PORT, () => {
            console.log(`⚙️  Server is running at port: ${PORT}`);
        });
    } catch (error) {
        console.error("❌ Startup failed ->", error);
        process.exit(1);
    }
}

startServer();