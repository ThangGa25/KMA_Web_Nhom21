// Địa chỉ API game: /api/games, /api/games/the-loai, /api/games/:idOrSlug. Người làm: Thắng
const express = require('express');
const router = express.Router();
const gameController = require('../controllers/game.controller');

// Lưu ý: đặt '/the-loai' TRƯỚC '/:idOrSlug', nếu không Express sẽ hiểu nhầm "the-loai" là mã game
router.get('/the-loai', gameController.layTheLoai);
router.get('/', gameController.layDanhSach);
router.get('/:idOrSlug', gameController.layChiTiet);

module.exports = router;
