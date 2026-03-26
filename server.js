require('dotenv').config();
const express = require('express');
const { MongoClient } = require('mongodb');
const { pgPool } = require('./db.js');

const app = express();
const port = process.env.PORT || 3000;

let mongoClient;
let db;

async function connectMongo() {
    mongoClient = new MongoClient(process.env.MONGO_URI || 'mongodb://localhost:27017');
    await mongoClient.connect();
    db = mongoClient.db('recommendations');
    console.log('Conectado a MongoDB');
}

app.get('/users/:id/recommendations', async (req, res) => {
    try {
        const userId = req.params.id;
        const collection = db.collection('recommendations');
        const result = await collection.findOne({ user_id: userId });

        if (!result) {
            return res.status(404).json({ error: 'No se encontraron recomendaciones para este usuario' });
        }

        // Extraer book_ids
        const bookIds = result.recommendations.map(rec => rec.book_id);

        if (bookIds.length === 0) {
            return res.json({
                user_id: result.user_id,
                generated_at: result.generatedAt,
                recommendations: []
            });
        }

        // Query a PostgreSQL para obtener datos completos de libros
        const booksResult = await pgPool.query(`
            SELECT id, title, category, author, price
            FROM books
            WHERE id = ANY($1)
        `, [bookIds]);

        // Crear mapa de book_id a datos completos
        const booksMap = new Map();
        booksResult.rows.forEach(book => {
            booksMap.set(book.id, book);
        });

        // Mapear recomendaciones con datos completos, manteniendo orden
        const enrichedRecommendations = result.recommendations.map(rec => {
            const bookData = booksMap.get(rec.book_id);
            return {
                book_id: rec.book_id,
                score: rec.score,
                title: bookData?.title || 'Título no encontrado',
                author: bookData?.author || 'Autor no encontrado',
                category: bookData?.category || 'Categoría no encontrada',
                price: bookData?.price || 0
            };
        });

        res.json({
            user_id: result.user_id,
            generated_at: result.generatedAt,
            recommendations: enrichedRecommendations
        });
    } catch (err) {
        console.error('Error al obtener recomendaciones:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

app.listen(port, async () => {
    await connectMongo();
    console.log(`Servidor corriendo en http://localhost:${port}`);
});