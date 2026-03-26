const { pgPool, connectMongo } = require('./db.js');
const { getRecommendationsForUser } = require('./recomendador.js');

async function main() {
    let mongoDb;
    try {
        mongoDb = await connectMongo();
        const collection = mongoDb.collection('recommendations');

        const userRes = await pgPool.query('SELECT id FROM users');
        if (!userRes.rows.length) {
            console.log('No se encontraron usuarios en la base de datos de PostgreSQL.');
            return;
        }

        for (const user of userRes.rows) {
            try {
                const recommendations = await getRecommendationsForUser(pgPool, user.id);
                await collection.updateOne(
                    { user_id: user.id },
                    { $set: {
                        user_id: user.id,
                        recommendations,
                        generatedAt: new Date(),
                    } },
                    { upsert: true }
                );
                console.log(`Recomendaciones para el usuario ${user.id} guardadas en MongoDB.`);
            } catch (userErr) {
                console.error(`Error procesando usuario ${user.id}:`, userErr);
                continue;
            }
        }

        console.log('Proceso de generación de recomendaciones completado.');
    } catch (err) {
        console.error('Error en el proceso de generación de recomendaciones:', err);
        process.exitCode = 1;
    } finally {
        try {
            await pgPool.end();
        } catch (err) {
            console.error('Error cerrando la conexión PostgreSQL:', err);
        }
        if (mongoDb?.client) {
            try {
                await mongoDb.client.close();
            } catch (err) {
                console.error('Error cerrando la conexión MongoDB:', err);
            }
        }
    }
}

main().catch(err => {
    console.error('Error no capturado en main():', err);
    process.exit(1);
});