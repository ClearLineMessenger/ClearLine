import 'dotenv/config';
import { createApiApp } from '../server/apiApp.ts';

const app = createApiApp({ mountApiNotFound: true });

export default app;
