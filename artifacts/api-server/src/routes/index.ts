import { Router, type IRouter } from "express";
import healthRouter from "./health";
import societyRouter from "./society";

const router: IRouter = Router();

router.use(healthRouter);
router.use(societyRouter);

export default router;
