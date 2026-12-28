import { Router } from 'express';
import { login, registerCivilian } from './auth.controller';
import { validateCivilianRegistration, validateLogin } from './auth.validation';
import { validatePasswordReset } from './auth.validation';
import { resetPassword } from './auth.controller';
import { authenticate } from '../../middlewares/authentication';

const authRouter = Router();

authRouter.post('/register', validateCivilianRegistration, registerCivilian);
authRouter.post('/login', validateLogin, login);
authRouter.post('/password-reset', authenticate, validatePasswordReset, resetPassword);

export { authRouter };
