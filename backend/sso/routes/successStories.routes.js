import express from 'express';
import { handleSuccessStoriesSSO } from '../controller/successStories.controller.js';

const router = express.Router();

// Final endpoints: GET/POST /api/dashboard/sso, /api/stories/sso, /dashboard/sso?token=VAAVE_TOKEN
router.all('/sso', handleSuccessStoriesSSO);
router.all('/sso/callback', handleSuccessStoriesSSO);
router.all('/sso/newsite', handleSuccessStoriesSSO);

export default router;
