import { UUIDGeneratorAPI } from "../utils/uuidv7.utils.js";
import { Router } from "express";

const router = Router();

router.get("/uuid",UUIDGeneratorAPI);

export default router;