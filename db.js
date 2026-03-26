const { Pool } = require('pg');
const { MongoClient } = require('mongodb');
const { configDotenv } = require('dotenv');

configDotenv();

const pgPool = new Pool({
    user: process.env.PG_USER,
    host: process.env.PG_HOST,
    database: process.env.PG_DATABASE,
    password: process.env.PG_PASSWORD,
    port: Number(process.env.PG_PORT),
});

const mongoClient = new MongoClient(process.env.MONGO_URI);

async function connectMongo() {
    await mongoClient.connect();
    return mongoClient.db('recommendations');
}

module.exports = {
    pgPool,
    connectMongo
};