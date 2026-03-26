async function topVentas(pgPool) {
    const result = await pgPool.query(`
        SELECT book_id
        FROM purchases
        GROUP BY book_id
        ORDER BY COUNT(*) DESC
        LIMIT 10
    `);
    return result.rows;
}

async function getRecommendationsForUser(pgPool, userId) {
    // Libros del usuario
    const userBooksResult = await pgPool.query(`
        SELECT book_id
        FROM purchases
        WHERE user_id = $1
    `, [userId]);
    console.log('Libros del usuario:', userBooksResult.rows);
    const userBooks = userBooksResult.rows.map(row => row.book_id);

    if (userBooks.length === 0) {
        console.log('El usuario no ha comprado ningún libro. Recomendando los más vendidos.');
        return await topVentas(pgPool);
    }

    // Usuarios similares
    const similarUsersResult = await pgPool.query(`
        SELECT DISTINCT user_id
        FROM purchases
        WHERE book_id = ANY($1) AND user_id != $2
    `, [userBooks, userId]);
    console.log('Usuarios similares:', similarUsersResult.rows);
    const similarUsers = similarUsersResult.rows.map(row => row.user_id);

    if (similarUsers.length === 0) {
        console.log('No se encontraron usuarios similares. Recomendando los más vendidos.');
        return await topVentas(pgPool);
    }

    // Recomendaciones basadas en usuarios similares
    const recommendationsResult = await pgPool.query(`
        SELECT book_id
        FROM purchases
        WHERE user_id = ANY($1) AND book_id != ALL($2)
        GROUP BY book_id
        ORDER BY COUNT(*) DESC
        LIMIT 10
    `, [similarUsers, userBooks]);
    console.log('Recomendaciones basadas en usuarios similares:', recommendationsResult.rows);
    return recommendationsResult.rows;
}

module.exports = {
    getRecommendationsForUser,
    topVentas
};