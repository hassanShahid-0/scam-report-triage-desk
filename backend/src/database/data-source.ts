import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from '../config/typeorm.config';

dotenv.config();

/** Used by the TypeORM CLI (migration:run / revert / generate) and the seed script. */
const AppDataSource = new DataSource(buildTypeOrmOptions(process.env));
export default AppDataSource;
