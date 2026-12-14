import express from 'express';
import { handleWebinarSSO } from '../../controller/sso/successStories.controller.js';

const router = express.Router();

// Final endpoint: GET/POST /api/stories/sso, /api/dashboard/sso, /dashboard/sso?token=VAAVE_TOKEN
router.all('/sso', handleWebinarSSO);
router.all('/sso/callback', handleWebinarSSO);
router.all('/sso/newsite', handleWebinarSSO);

export default router;
