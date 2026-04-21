/**
 * 网页版斗地主游戏 - JavaScript 核心逻辑
 * 
 * 功能说明：
 * - 牌的定义和排序
 * - 洗牌算法
 * - 发牌动画
 * - 抢地主逻辑
 * - 出牌规则判断
 * - 回合切换
 * - 胜负判定
 * - 交互效果
 */

$(document).ready(function() {
    /**
     * ============================================
     * 游戏配置和常量定义
     * ============================================
     */
    
    // 牌的花色定义
    const SUITS = {
        SPADE: '♠',    // 黑桃
        HEART: '♥',    // 红桃
        CLUB: '♣',     // 梅花
        DIAMOND: '♦',  // 方块
        JOKER: '★'     // 大小王
    };
    
    // 牌的值定义
    const VALUES = {
        '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
        'J': 11, 'Q': 12, 'K': 13, 'A': 14, '2': 15, 'small_joker': 16, 'big_joker': 17
    };
    
    // 牌的显示值
    const DISPLAY_VALUES = {
        3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
        11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王'
    };
    
    /**
     * ============================================
     * 游戏状态管理
     * ============================================
     */
    
    // 游戏配置
    const GAME_CONFIG = {
        // 出牌倒计时（秒）
        PLAY_TIMEOUT: 30,
        // 警告阈值（秒）
        WARNING_THRESHOLD: 10,
        // 危险阈值（秒）
        DANGER_THRESHOLD: 5
    };
    
    const gameState = {
        // 游戏阶段：'idle' | 'dealing' | 'calling_landlord' | 'playing' | 'game_over'
        phase: 'idle',
        
        // 当前玩家（0=用户，1=电脑1，2=电脑2）
        currentPlayer: 0,
        
        // 地主玩家
        landlord: -1,
        
        // 牌堆（54张牌）
        deck: [],
        
        // 底牌（3张）
        dipai: [],
        
        // 玩家手牌
        players: [
            { cards: [], playedCards: [], isAI: false },   // 玩家0 - 用户
            { cards: [], playedCards: [], isAI: true },    // 玩家1 - 电脑
            { cards: [], playedCards: [], isAI: true }     // 玩家2 - 电脑
        ],
        
        // 最后出牌的玩家
        lastPlayer: -1,
        
        // 最后出的牌
        lastPlayedCards: [],
        
        // 上一轮出牌类型
        lastPlayType: null,
        
        // 叫地主状态
        callLandlordCount: 0,
        
        // 当前选中的牌
        selectedCards: [],
        
        // 游戏结束标志
        isGameOver: false,
        
        // 倒计时相关
        countdownTimer: null,
        countdownValue: GAME_CONFIG.PLAY_TIMEOUT
    };
    
    /**
     * ============================================
     * 牌的类定义
     * ============================================
     */
    
    class Card {
        constructor(suit, value, isJoker = false, jokerType = '') {
            this.suit = suit;           // 花色
            this.value = value;         // 值的权重（用于比较）
            this.isJoker = isJoker;     // 是否是王
            this.jokerType = jokerType; // 'small' 或 'big'
            
            // 根据值计算显示值
            if (isJoker) {
                this.displayValue = jokerType === 'big' ? '大王' : '小王';
                this.value = jokerType === 'big' ? 17 : 16;
            } else {
                this.displayValue = DISPLAY_VALUES[value] || value;
            }
            
            // 颜色（红/黑）
            this.color = (suit === SUITS.HEART || suit === SUITS.DIAMOND) ? 'red' : 'black';
        }
        
        // 生成牌的 HTML 元素
        toHTML(showBack = false) {
            if (showBack) {
                return '<div class="card back"></div>';
            }
            
            let extraClass = '';
            if (this.isJoker) {
                extraClass = this.jokerType === 'big' ? 'joker-red' : 'joker-black';
            } else {
                extraClass = this.color;
            }
            
            // 花色显示
            let suitDisplay = this.suit;
            let valueDisplay = this.displayValue;
            
            // 特殊处理王
            if (this.isJoker) {
                suitDisplay = '🃏';
                // 对于王，用文字替代花色
                return `
                    <div class="card ${extraClass}" data-value="${this.value}" data-suit="${this.suit}">
                        <div class="card-corner-top-left">
                            <div class="card-corner-value">${valueDisplay.charAt(0)}</div>
                            <div class="card-corner-suit">${suitDisplay}</div>
                        </div>
                        <div class="card-center-suit">${valueDisplay}</div>
                        <div class="card-corner-bottom-right">
                            <div class="card-corner-value">${valueDisplay.charAt(0)}</div>
                            <div class="card-corner-suit">${suitDisplay}</div>
                        </div>
                    </div>
                `;
            }
            
            // 普通牌的对称布局
            return `
                <div class="card ${extraClass}" data-value="${this.value}" data-suit="${this.suit}">
                    <div class="card-corner-top-left">
                        <div class="card-corner-value">${valueDisplay}</div>
                        <div class="card-corner-suit">${suitDisplay}</div>
                    </div>
                    <div class="card-center-suit">${suitDisplay}</div>
                    <div class="card-corner-bottom-right">
                        <div class="card-corner-value">${valueDisplay}</div>
                        <div class="card-corner-suit">${suitDisplay}</div>
                    </div>
                </div>
            `;
        }
    }
    
    /**
     * ============================================
     * 牌型判断工具类
     * ============================================
     */
    
    const CardType = {
        // 单张
        SINGLE: 'single',
        // 对子
        PAIR: 'pair',
        // 三张
        TRIPLE: 'triple',
        // 三带一
        TRIPLE_ONE: 'triple_one',
        // 三带二
        TRIPLE_TWO: 'triple_two',
        // 顺子
        STRAIGHT: 'straight',
        // 连对
        STRAIGHT_PAIR: 'straight_pair',
        // 飞机不带
        PLANE: 'plane',
        // 飞机带单
        PLANE_SINGLE: 'plane_single',
        // 飞机带双
        PLANE_PAIR: 'plane_pair',
        // 四带二
        FOUR_TWO: 'four_two',
        // 炸弹
        BOMB: 'bomb',
        // 王炸
        ROCKET: 'rocket',
        // 不出
        PASS: 'pass'
    };
    
    /**
     * 判断牌型
     * @param {Array<Card>} cards - 要判断的牌数组
     * @returns {Object} 包含 type, mainValue, length 等信息
     */
    function determineCardType(cards) {
        if (!cards || cards.length === 0) {
            return null;
        }
        
        // 按值排序
        const sortedCards = [...cards].sort((a, b) => a.value - b.value);
        const cardCount = sortedCards.length;
        
        // 统计每个值的数量
        const valueCount = {};
        const values = [];
        
        sortedCards.forEach(card => {
            if (!valueCount[card.value]) {
                valueCount[card.value] = 0;
                values.push(card.value);
            }
            valueCount[card.value]++;
        });
        
        values.sort((a, b) => a - b);
        
        // 判断王炸
        if (cardCount === 2 && values.includes(16) && values.includes(17)) {
            return {
                type: CardType.ROCKET,
                mainValue: 17,
                length: cardCount
            };
        }
        
        // 单张
        if (cardCount === 1) {
            return {
                type: CardType.SINGLE,
                mainValue: sortedCards[0].value,
                length: cardCount
            };
        }
        
        // 对子
        if (cardCount === 2 && valueCount[values[0]] === 2) {
            return {
                type: CardType.PAIR,
                mainValue: values[0],
                length: cardCount
            };
        }
        
        // 三张
        if (cardCount === 3 && valueCount[values[0]] === 3) {
            return {
                type: CardType.TRIPLE,
                mainValue: values[0],
                length: cardCount
            };
        }
        
        // 炸弹
        if (cardCount === 4 && valueCount[values[0]] === 4) {
            return {
                type: CardType.BOMB,
                mainValue: values[0],
                length: cardCount
            };
        }
        
        // 三带一
        if (cardCount === 4) {
            for (let v in valueCount) {
                if (valueCount[v] === 3) {
                    return {
                        type: CardType.TRIPLE_ONE,
                        mainValue: parseInt(v),
                        length: cardCount
                    };
                }
            }
        }
        
        // 三带二
        if (cardCount === 5) {
            let tripleValue = -1;
            let hasPair = false;
            
            for (let v in valueCount) {
                if (valueCount[v] === 3) {
                    tripleValue = parseInt(v);
                } else if (valueCount[v] === 2) {
                    hasPair = true;
                }
            }
            
            if (tripleValue !== -1 && hasPair) {
                return {
                    type: CardType.TRIPLE_TWO,
                    mainValue: tripleValue,
                    length: cardCount
                };
            }
        }
        
        // 顺子 (至少5张连续单牌，不包括2和王)
        if (cardCount >= 5) {
            let isStraight = true;
            
            // 检查是否都是单牌且连续
            if (values.length === cardCount) {
                for (let i = 1; i < values.length; i++) {
                    if (values[i] - values[i-1] !== 1) {
                        isStraight = false;
                        break;
                    }
                }
                
                // 不能包含2或王
                if (isStraight && values[values.length-1] <= 14) {
                    return {
                        type: CardType.STRAIGHT,
                        mainValue: values[values.length-1],
                        length: cardCount
                    };
                }
            }
        }
        
        // 连对 (至少3对连续对子，不包括2和王)
        if (cardCount >= 6 && cardCount % 2 === 0) {
            let isStraightPair = true;
            
            // 检查是否都是对子且连续
            for (let v in valueCount) {
                if (valueCount[v] !== 2) {
                    isStraightPair = false;
                    break;
                }
            }
            
            if (isStraightPair) {
                for (let i = 1; i < values.length; i++) {
                    if (values[i] - values[i-1] !== 1) {
                        isStraightPair = false;
                        break;
                    }
                }
                
                if (isStraightPair && values[values.length-1] <= 14) {
                    return {
                        type: CardType.STRAIGHT_PAIR,
                        mainValue: values[values.length-1],
                        length: cardCount
                    };
                }
            }
        }
        
        // 四带二
        if (cardCount === 6 || cardCount === 8) {
            let fourValue = -1;
            let hasSingleOrPair = true;
            
            for (let v in valueCount) {
                if (valueCount[v] === 4) {
                    fourValue = parseInt(v);
                } else if (valueCount[v] !== 1 && valueCount[v] !== 2) {
                    hasSingleOrPair = false;
                }
            }
            
            if (fourValue !== -1 && hasSingleOrPair) {
                return {
                    type: CardType.FOUR_TWO,
                    mainValue: fourValue,
                    length: cardCount
                };
            }
        }
        
        // 飞机相关判断
        if (cardCount >= 6) {
            // 找出所有三张或更多的牌值
            const tripleValues = [];
            const otherCounts = [];
            
            for (let v in valueCount) {
                if (valueCount[v] >= 3) {
                    tripleValues.push(parseInt(v));
                }
                otherCounts.push(valueCount[v]);
            }
            
            tripleValues.sort((a, b) => a - b);
            
            // 检查是否为连续的三张
            if (tripleValues.length >= 2) {
                let isContinuous = true;
                for (let i = 1; i < tripleValues.length; i++) {
                    if (tripleValues[i] - tripleValues[i-1] !== 1) {
                        isContinuous = false;
                        break;
                    }
                }
                
                if (isContinuous && tripleValues[tripleValues.length-1] <= 14) {
                    const tripleCount = tripleValues.length;
                    const totalTripleCards = tripleCount * 3;
                    const extraCards = cardCount - totalTripleCards;
                    
                    // 飞机不带
                    if (extraCards === 0) {
                        return {
                            type: CardType.PLANE,
                            mainValue: tripleValues[tripleValues.length-1],
                            length: cardCount,
                            tripleCount: tripleCount
                        };
                    }
                    
                    // 飞机带单
                    if (extraCards === tripleCount) {
                        let allSingle = true;
                        for (let v in valueCount) {
                            const cnt = valueCount[v];
                            if (cnt !== 3 && cnt !== 1) {
                                allSingle = false;
                                break;
                            }
                        }
                        
                        if (allSingle) {
                            return {
                                type: CardType.PLANE_SINGLE,
                                mainValue: tripleValues[tripleValues.length-1],
                                length: cardCount,
                                tripleCount: tripleCount
                            };
                        }
                    }
                    
                    // 飞机带双
                    if (extraCards === tripleCount * 2) {
                        let allPair = true;
                        for (let v in valueCount) {
                            const cnt = valueCount[v];
                            if (cnt !== 3 && cnt !== 2) {
                                allPair = false;
                                break;
                            }
                        }
                        
                        if (allPair) {
                            return {
                                type: CardType.PLANE_PAIR,
                                mainValue: tripleValues[tripleValues.length-1],
                                length: cardCount,
                                tripleCount: tripleCount
                            };
                        }
                    }
                }
            }
        }
        
        // 无法识别的牌型
        return null;
    }
    
    /**
     * 判断当前出牌是否能压住上一手牌
     * @param {Array<Card>} currentCards - 当前要出的牌
     * @param {Object} lastType - 上一手牌的类型信息
     * @returns {Boolean} 是否能压住
     */
    function canBeat(currentCards, lastType) {
        // 如果没有上一手牌，只要是有效牌型即可
        if (!lastType || lastType.type === CardType.PASS) {
            return determineCardType(currentCards) !== null;
        }
        
        const currentType = determineCardType(currentCards);
        if (!currentType) {
            return false;
        }
        
        // 王炸可以压任何牌
        if (currentType.type === CardType.ROCKET) {
            return true;
        }
        
        // 炸弹可以压非炸弹
        if (currentType.type === CardType.BOMB) {
            if (lastType.type === CardType.ROCKET) {
                return false;
            }
            if (lastType.type === CardType.BOMB) {
                return currentType.mainValue > lastType.mainValue;
            }
            return true;
        }
        
        // 同类型比较
        if (currentType.type === lastType.type) {
            // 长度必须相同（除了炸弹和王炸）
            if (currentType.length !== lastType.length) {
                return false;
            }
            
            // 比较主值
            return currentType.mainValue > lastType.mainValue;
        }
        
        // 不同类型，无法比较
        return false;
    }
    
    /**
     * ============================================
     * 游戏核心逻辑
     * ============================================
     */
    
    /**
     * 初始化牌堆
     */
    function initDeck() {
        gameState.deck = [];
        
        // 生成普通牌 (3-A, 2)
        const suits = [SUITS.SPADE, SUITS.HEART, SUITS.CLUB, SUITS.DIAMOND];
        const values = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]; // 3,4,...K,A,2
        
        suits.forEach(suit => {
            values.forEach(value => {
                gameState.deck.push(new Card(suit, value));
            });
        });
        
        // 大小王
        gameState.deck.push(new Card(SUITS.JOKER, 16, true, 'small'));
        gameState.deck.push(new Card(SUITS.JOKER, 17, true, 'big'));
    }
    
    /**
     * 洗牌算法 (Fisher-Yates)
     */
    function shuffleDeck() {
        for (let i = gameState.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [gameState.deck[i], gameState.deck[j]] = [gameState.deck[j], gameState.deck[i]];
        }
    }
    
    /**
     * 发牌（带动画效果）
     */
    async function dealCards() {
        gameState.phase = 'dealing';
        updateGameStatus('正在发牌...');
        
        // 清空玩家牌
        gameState.players.forEach(player => {
            player.cards = [];
            player.playedCards = [];
        });
        gameState.dipai = [];
        gameState.landlord = -1;
        gameState.lastPlayer = -1;
        gameState.lastPlayedCards = [];
        gameState.lastPlayType = null;
        gameState.callLandlordCount = 0;
        gameState.selectedCards = [];
        gameState.isGameOver = false;
        
        // 显示所有牌背面
        $('.player-cards').empty();
        $('.played-cards').empty();
        $('#dipai-cards').empty();
        $('#center-played-cards').empty();
        
        // 隐藏底牌
        for (let i = 0; i < 3; i++) {
            const backCard = $('<div class="card back dealing"></div>');
            $('#dipai-cards').append(backCard);
            await sleep(100);
        }
        
        // 发牌给三个玩家
        let dealIndex = 0;
        for (let i = 0; i < 51; i++) {
            const playerIndex = dealIndex % 3;
            const card = gameState.deck[i];
            gameState.players[playerIndex].cards.push(card);
            
            // 添加动画
            if (playerIndex === 0) {
                // 玩家0（自己）显示正面
                await showPlayerCard(playerIndex, card, false);
            } else {
                // 电脑玩家显示背面
                await showPlayerCard(playerIndex, card, true);
            }
            
            dealIndex++;
            await sleep(150);
        }
        
        // 底牌
        gameState.dipai = gameState.deck.slice(51, 54);
        
        // 对玩家的牌进行排序
        gameState.players.forEach((player, index) => {
            player.cards.sort((a, b) => b.value - a.value);
            if (index === 0) {
                renderPlayerCards(0, false);
            }
        });
        
        // 更新牌数显示
        updateAllPlayerCardCounts();
        
        gameState.phase = 'calling_landlord';
        updateGameStatus('抢地主阶段');
        
        // 随机决定谁先叫地主
        gameState.currentPlayer = Math.floor(Math.random() * 3);
        showMessage(`玩家${gameState.currentPlayer + 1}先叫地主`);
        
        await sleep(1000);
        startCallLandlord();
    }
    
    /**
     * 显示单张牌到玩家区域
     */
    function showPlayerCard(playerIndex, card, showBack) {
        return new Promise(resolve => {
            // 根据不同玩家使用不同的动画类
            let animClass = 'dealing';
            if (playerIndex === 0) {
                animClass = 'dealing-bottom'; // 从上方飞到底部（玩家0）
            } else if (playerIndex === 1) {
                animClass = 'dealing-top'; // 从下方飞到顶部（玩家1）
            } else {
                animClass = 'dealing-right'; // 从左方飞到右方（玩家2）
            }
            
            const cardHtml = showBack ? 
                `<div class="card back ${animClass}"></div>` : 
                card.toHTML(false);
            
            const $card = $(cardHtml);
            
            // 添加动画类（如果不是背面，需要手动添加）
            if (!showBack) {
                $card.addClass(animClass);
            }
            
            if (playerIndex === 0) {
                $('#my-cards').append($card);
            } else {
                const playerSelector = `#player${playerIndex} .player-cards`;
                $(playerSelector).append($card);
            }
            
            setTimeout(resolve, 50);
        });
    }
    
    /**
     * 渲染玩家的牌
     */
    function renderPlayerCards(playerIndex, showBack = false) {
        const player = gameState.players[playerIndex];
        let container;
        
        if (playerIndex === 0) {
            container = $('#my-cards');
        } else {
            container = $(`#player${playerIndex} .player-cards`);
        }
        
        container.empty();
        
        player.cards.forEach(card => {
            const cardHtml = showBack ? 
                '<div class="card back"></div>' : 
                card.toHTML(false);
            
            const $card = $(cardHtml);
            
            if (playerIndex === 0 && !showBack) {
                // 为玩家自己的牌添加点击事件
                $card.on('click', function() {
                    if (gameState.phase !== 'playing' || 
                        gameState.currentPlayer !== 0 || 
                        gameState.isGameOver) {
                        return;
                    }
                    
                    const $this = $(this);
                    const value = parseInt($this.data('value'));
                    const suit = $this.data('suit');
                    
                    if ($this.hasClass('selected')) {
                        $this.removeClass('selected');
                        // 从选中列表移除
                        gameState.selectedCards = gameState.selectedCards.filter(c => 
                            !(c.value === value && c.suit === suit)
                        );
                    } else {
                        $this.addClass('selected');
                        // 添加到选中列表
                        const foundCard = player.cards.find(c => 
                            c.value === value && c.suit === suit
                        );
                        if (foundCard) {
                            gameState.selectedCards.push(foundCard);
                        }
                    }
                });
            }
            
            container.append($card);
        });
        
        // 处理电脑玩家牌的重叠显示
        if (playerIndex !== 0) {
            const cards = container.find('.card');
            const totalCards = cards.length;
            const offset = playerIndex === 2 ? 20 : 15; // 右侧玩家稍微大一点
            
            cards.each(function(index) {
                if (playerIndex === 1) {
                    // 上方玩家 - 水平重叠
                    const leftPos = (index - totalCards / 2) * offset;
                    $(this).css({
                        'position': 'absolute',
                        'left': `calc(50% + ${leftPos}px)`,
                        'top': '0'
                    });
                } else if (playerIndex === 2) {
                    // 右侧玩家 - 垂直重叠
                    const topPos = (index - totalCards / 2) * offset;
                    $(this).css({
                        'position': 'absolute',
                        'top': `calc(50% + ${topPos}px)`,
                        'left': '0'
                    });
                }
            });
        }
    }
    
    /**
     * 更新所有玩家的牌数显示
     */
    function updateAllPlayerCardCounts() {
        gameState.players.forEach((player, index) => {
            $(`#player${index} .player-cards-count`).text(`剩余牌: ${player.cards.length}`);
        });
    }
    
    /**
     * 开始抢地主阶段
     */
    function startCallLandlord() {
        if (gameState.phase !== 'calling_landlord') return;
        
        if (gameState.currentPlayer === 0) {
            // 玩家自己叫地主
            showCallLandlordButtons();
            updateGameStatus('请选择是否叫地主');
        } else {
            // 电脑叫地主
            setTimeout(() => {
                aiCallLandlord();
            }, 1000);
        }
    }
    
    /**
     * 显示叫地主按钮
     */
    function showCallLandlordButtons() {
        $('.game-btn').hide();
        $('#btn-call-landlord').show();
        $('#btn-no-call').show();
    }
    
    /**
     * 电脑叫地主逻辑
     */
    function aiCallLandlord() {
        const player = gameState.players[gameState.currentPlayer];
        const cards = player.cards;
        
        // 简单AI：根据牌的好坏决定是否叫地主
        let score = 0;
        
        // 统计大牌
        cards.forEach(card => {
            if (card.value >= 15) score += 2; // 2
            if (card.value >= 16) score += 5; // 大小王
        });
        
        // 统计炸弹
        const valueCount = {};
        cards.forEach(card => {
            if (!valueCount[card.value]) valueCount[card.value] = 0;
            valueCount[card.value]++;
        });
        
        for (let v in valueCount) {
            if (valueCount[v] === 4) score += 8; // 炸弹
        }
        
        // 统计王炸
        const hasSmallJoker = cards.some(c => c.value === 16);
        const hasBigJoker = cards.some(c => c.value === 17);
        if (hasSmallJoker && hasBigJoker) score += 15;
        
        // 随机因素
        score += Math.random() * 5;
        
        // 决定是否叫地主
        const shouldCall = score > 10;
        
        if (shouldCall) {
            showMessage(`玩家${gameState.currentPlayer + 1}叫地主！`);
            gameState.landlord = gameState.currentPlayer;
            
            setTimeout(() => {
                becomeLandlord(gameState.currentPlayer);
            }, 1000);
        } else {
            showMessage(`玩家${gameState.currentPlayer + 1}不叫`);
            gameState.callLandlordCount++;
            
            if (gameState.callLandlordCount >= 3) {
                // 都不叫，重新发牌
                showMessage('没有人叫地主，重新发牌');
                setTimeout(() => {
                    startGame();
                }, 2000);
            } else {
                // 下一个玩家
                gameState.currentPlayer = (gameState.currentPlayer + 1) % 3;
                setTimeout(() => {
                    startCallLandlord();
                }, 500);
            }
        }
    }
    
    /**
     * 成为地主
     */
    function becomeLandlord(playerIndex) {
        gameState.landlord = playerIndex;
        gameState.phase = 'playing';
        
        // 显示底牌
        showDipai();
        
        // 把底牌给地主
        const landlordPlayer = gameState.players[playerIndex];
        gameState.dipai.forEach(card => {
            landlordPlayer.cards.push(card);
        });
        
        // 重新排序
        landlordPlayer.cards.sort((a, b) => b.value - a.value);
        
        // 更新显示
        if (playerIndex === 0) {
            renderPlayerCards(0, false);
        } else {
            renderPlayerCards(playerIndex, true);
        }
        updateAllPlayerCardCounts();
        
        // 显示地主标识
        $('.player-role').text('');
        $(`#player${playerIndex} .player-role`).addClass('landlord').text('地主');
        
        // 地主先出牌
        gameState.currentPlayer = playerIndex;
        gameState.lastPlayer = -1;
        gameState.lastPlayedCards = [];
        gameState.lastPlayType = null;
        
        showMessage(`玩家${playerIndex + 1}是地主！`);
        updateGameStatus(`玩家${playerIndex + 1}先出牌`);
        
        setTimeout(() => {
            startPlaying();
        }, 1500);
    }
    
    /**
     * 显示底牌
     */
    function showDipai() {
        $('#dipai-cards').empty();
        
        gameState.dipai.forEach(card => {
            const cardHtml = card.toHTML(false);
            const $card = $(cardHtml);
            $card.addClass('playing');
            $('#dipai-cards').append($card);
        });
    }
    
    /**
     * 开始出牌阶段
     */
    function startPlaying() {
        if (gameState.phase !== 'playing' || gameState.isGameOver) return;
        
        // 更新当前回合玩家信息高亮
        $('.player-info').removeClass('current-turn');
        $(`#player${gameState.currentPlayer} .player-info`).addClass('current-turn');
        
        $('#current-player-info').text(`当前回合: 玩家${gameState.currentPlayer + 1}`);
        
        if (gameState.currentPlayer === 0) {
            // 玩家自己出牌
            showPlayButtons();
            gameState.selectedCards = [];
            $('.card.selected').removeClass('selected');
            updateGameStatus('轮到你出牌，请选择要出的牌');
            
            // 启动倒计时
            startCountdown();
        } else {
            // 电脑出牌 - 确保停止倒计时
            stopCountdown();
            
            updateGameStatus(`玩家${gameState.currentPlayer + 1}正在思考...`);
            setTimeout(() => {
                aiPlay();
            }, 1000);
        }
    }
    
    /**
     * 显示出牌按钮
     */
    function showPlayButtons() {
        $('.game-btn').hide();
        $('#btn-play').show();
        $('#btn-pass').show();
        $('#btn-hint').show();
        
        // 如果是第一个出牌，不能"不出"
        if (gameState.lastPlayer === -1) {
            $('#btn-pass').hide();
        }
    }
    
    /**
     * 电脑出牌逻辑
     */
    function aiPlay() {
        const player = gameState.players[gameState.currentPlayer];
        const cards = player.cards;
        
        let cardsToPlay = [];
        let pass = false;
        
        if (gameState.lastPlayer === -1 || gameState.lastPlayer === gameState.currentPlayer) {
            // 自由出牌（自己是上一个出牌的，或者第一个出牌）
            cardsToPlay = aiFindFreePlay(cards);
        } else {
            // 需要压牌
            cardsToPlay = aiFindBeatPlay(cards, gameState.lastPlayType);
            
            if (cardsToPlay.length === 0) {
                // 无法压牌，选择不出
                pass = true;
            }
        }
        
        if (pass) {
            // 不出
            showMessage(`玩家${gameState.currentPlayer + 1}不出`);
            
            // 记录不出
            gameState.players[gameState.currentPlayer].playedCards = [];
            renderPlayedCards(gameState.currentPlayer, true);
            
            // 下一个玩家
            gameState.currentPlayer = (gameState.currentPlayer + 1) % 3;
            
            setTimeout(() => {
                startPlaying();
            }, 1000);
        } else {
            // 出牌
            executePlay(gameState.currentPlayer, cardsToPlay);
        }
    }
    
    /**
     * AI自由出牌策略
     */
    function aiFindFreePlay(cards) {
        const result = [];
        const valueCount = {};
        
        // 统计每个值的数量
        cards.forEach(card => {
            if (!valueCount[card.value]) valueCount[card.value] = [];
            valueCount[card.value].push(card);
        });
        
        const values = Object.keys(valueCount).map(v => parseInt(v)).sort((a, b) => a - b);
        
        // 策略：先出单张的小牌，或对子，或三张
        // 1. 先找最小的单张（不包括王和2）
        for (let v of values) {
            if (valueCount[v].length === 1 && v <= 14) { // 不包括2和王
                result.push(valueCount[v][0]);
                return result;
            }
        }
        
        // 2. 找最小的对子
        for (let v of values) {
            if (valueCount[v].length === 2 && v <= 14) {
                result.push(...valueCount[v]);
                return result;
            }
        }
        
        // 3. 找三张
        for (let v of values) {
            if (valueCount[v].length === 3 && v <= 14) {
                result.push(...valueCount[v]);
                // 可以带一个单张
                for (let v2 of values) {
                    if (v2 !== v && valueCount[v2].length >= 1) {
                        result.push(valueCount[v2][0]);
                        break;
                    }
                }
                return result;
            }
        }
        
        // 4. 炸弹（如果只剩炸弹了）
        for (let v of values) {
            if (valueCount[v].length === 4) {
                result.push(...valueCount[v]);
                return result;
            }
        }
        
        // 5. 实在不行出最小的牌（包括2和王）
        if (cards.length > 0) {
            const sortedCards = [...cards].sort((a, b) => a.value - b.value);
            result.push(sortedCards[0]);
        }
        
        return result;
    }
    
    /**
     * AI找能压住上一手牌的牌
     */
    function aiFindBeatPlay(cards, lastType) {
        const result = [];
        
        if (!lastType) return result;
        
        const valueCount = {};
        cards.forEach(card => {
            if (!valueCount[card.value]) valueCount[card.value] = [];
            valueCount[card.value].push(card);
        });
        
        const values = Object.keys(valueCount).map(v => parseInt(v)).sort((a, b) => a - b);
        
        // 检查王炸
        const hasSmallJoker = cards.some(c => c.value === 16);
        const hasBigJoker = cards.some(c => c.value === 17);
        if (hasSmallJoker && hasBigJoker && lastType.type !== CardType.ROCKET) {
            result.push(...cards.filter(c => c.value >= 16));
            return result;
        }
        
        // 检查同类型牌
        switch (lastType.type) {
            case CardType.SINGLE:
                // 找比 lastType.mainValue 大的单张
                for (let v of values) {
                    if (v > lastType.mainValue && valueCount[v].length >= 1) {
                        result.push(valueCount[v][0]);
                        return result;
                    }
                }
                break;
                
            case CardType.PAIR:
                // 找比 lastType.mainValue 大的对子
                for (let v of values) {
                    if (v > lastType.mainValue && valueCount[v].length >= 2) {
                        result.push(...valueCount[v].slice(0, 2));
                        return result;
                    }
                }
                break;
                
            case CardType.TRIPLE:
                for (let v of values) {
                    if (v > lastType.mainValue && valueCount[v].length >= 3) {
                        result.push(...valueCount[v].slice(0, 3));
                        return result;
                    }
                }
                break;
                
            case CardType.TRIPLE_ONE:
                // 三带一
                for (let v of values) {
                    if (v > lastType.mainValue && valueCount[v].length >= 3) {
                        result.push(...valueCount[v].slice(0, 3));
                        // 找一个单张带上
                        for (let v2 of values) {
                            if (v2 !== v && valueCount[v2].length >= 1) {
                                result.push(valueCount[v2][0]);
                                return result;
                            }
                        }
                    }
                }
                break;
                
            case CardType.STRAIGHT:
                // 简单处理：不找顺子了，直接用炸弹
                break;
                
            case CardType.BOMB:
                // 找更大的炸弹
                for (let v of values) {
                    if (v > lastType.mainValue && valueCount[v].length === 4) {
                        result.push(...valueCount[v]);
                        return result;
                    }
                }
                break;
        }
        
        // 检查炸弹（如果不是同类型且有炸弹）
        if (lastType.type !== CardType.BOMB && lastType.type !== CardType.ROCKET) {
            for (let v of values) {
                if (valueCount[v].length === 4) {
                    result.push(...valueCount[v]);
                    return result;
                }
            }
        }
        
        return result;
    }
    
    /**
     * 执行出牌
     */
    function executePlay(playerIndex, cardsToPlay) {
        const player = gameState.players[playerIndex];
        
        // 从手牌中移除
        cardsToPlay.forEach(card => {
            const index = player.cards.findIndex(c => 
                c.value === card.value && c.suit === card.suit
            );
            if (index !== -1) {
                player.cards.splice(index, 1);
            }
        });
        
        // 更新玩家的已出牌
        player.playedCards = [...cardsToPlay];
        
        // 更新游戏状态
        gameState.lastPlayer = playerIndex;
        gameState.lastPlayedCards = [...cardsToPlay];
        gameState.lastPlayType = determineCardType(cardsToPlay);
        
        // 渲染显示
        renderPlayerCards(playerIndex, playerIndex !== 0);
        renderPlayedCards(playerIndex, false);
        updateAllPlayerCardCounts();
        
        // 显示出牌消息
        const cardType = gameState.lastPlayType;
        let typeMsg = '';
        switch (cardType.type) {
            case CardType.SINGLE: typeMsg = '单张'; break;
            case CardType.PAIR: typeMsg = '对子'; break;
            case CardType.TRIPLE: typeMsg = '三张'; break;
            case CardType.TRIPLE_ONE: typeMsg = '三带一'; break;
            case CardType.TRIPLE_TWO: typeMsg = '三带二'; break;
            case CardType.STRAIGHT: typeMsg = '顺子'; break;
            case CardType.STRAIGHT_PAIR: typeMsg = '连对'; break;
            case CardType.PLANE: typeMsg = '飞机'; break;
            case CardType.PLANE_SINGLE: typeMsg = '飞机带单'; break;
            case CardType.PLANE_PAIR: typeMsg = '飞机带双'; break;
            case CardType.FOUR_TWO: typeMsg = '四带二'; break;
            case CardType.BOMB: typeMsg = '炸弹！'; break;
            case CardType.ROCKET: typeMsg = '王炸！！'; break;
        }
        
        showMessage(`玩家${playerIndex + 1}出牌: ${typeMsg}`);
        
        // 检查游戏是否结束
        if (player.cards.length === 0) {
            gameState.isGameOver = true;
            endGame(playerIndex);
            return;
        }
        
        // 下一个玩家
        gameState.currentPlayer = (gameState.currentPlayer + 1) % 3;
        
        setTimeout(() => {
            startPlaying();
        }, 1500);
    }
    
    /**
     * 渲染已出牌
     */
    function renderPlayedCards(playerIndex, isPass) {
        let container;
        
        if (playerIndex === 0) {
            container = $('#player0 .played-cards');
        } else if (playerIndex === 1) {
            container = $('#player1 .played-cards');
        } else {
            container = $('#player2 .played-cards');
        }
        
        // 清空其他玩家的出牌（简化显示）
        $('.played-cards').empty();
        $('#center-played-cards').empty();
        
        if (isPass) {
            // 不出，显示文字
            container.html('<div style="color: #aaa; font-size: 1.2rem;">不出</div>');
        } else {
            const player = gameState.players[playerIndex];
            const playType = gameState.lastPlayType;
            
            // 确定特效类
            let effectClass = 'playing-rotate'; // 默认使用带旋转的出牌动画
            let specialEffectClass = '';
            
            if (playType) {
                if (playType.type === CardType.ROCKET) {
                    specialEffectClass = 'rocket-effect'; // 王炸特效
                } else if (playType.type === CardType.BOMB) {
                    specialEffectClass = 'bomb-effect'; // 炸弹特效
                }
            }
            
            player.playedCards.forEach((card, index) => {
                const cardHtml = card.toHTML(false);
                const $card = $(cardHtml);
                
                // 添加动画类（错开时间，形成连出效果）
                setTimeout(() => {
                    $card.addClass(effectClass);
                    if (specialEffectClass) {
                        $card.addClass(specialEffectClass);
                    }
                    container.append($card);
                    
                    // 同时也在中心区域显示
                    const centerCardHtml = card.toHTML(false);
                    const $centerCard = $(centerCardHtml);
                    $centerCard.addClass(effectClass);
                    if (specialEffectClass) {
                        $centerCard.addClass(specialEffectClass);
                    }
                    $('#center-played-cards').append($centerCard);
                }, index * 100); // 每张牌间隔100ms出现
            });
        }
    }
    
    /**
     * 游戏结束
     */
    function endGame(winnerIndex) {
        gameState.isGameOver = true;
        gameState.phase = 'game_over';
        
        // 停止倒计时
        stopCountdown();
        
        // 移除所有玩家高亮
        $('.player-info').removeClass('current-turn');
        
        const isLandlordWin = winnerIndex === gameState.landlord;
        
        let message;
        if (winnerIndex === 0) {
            if (gameState.landlord === 0) {
                message = '恭喜你！地主获胜！';
            } else {
                message = '恭喜你！农民获胜！';
            }
        } else {
            if (isLandlordWin) {
                message = '游戏结束！地主获胜！';
            } else {
                message = '游戏结束！农民获胜！';
            }
        }
        
        showMessage(message);
        updateGameStatus(message);
        
        // 显示重新开始按钮
        $('.game-btn').hide();
        $('#btn-restart').show();
    }
    
    /**
     * ============================================
     * 辅助函数
     * ============================================
     */
    
    /**
     * 延时函数
     */
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    /**
     * 更新游戏状态显示
     */
    function updateGameStatus(text) {
        $('#game-status').text(text);
    }
    
    /**
     * 显示消息提示
     */
    function showMessage(text) {
        const $message = $('#message-content');
        $message.text(text);
        $message.addClass('show');
        
        setTimeout(() => {
            $message.removeClass('show');
        }, 2000);
    }
    
    /**
     * ============================================
     * 倒计时相关函数
     * ============================================
     */
    
    /**
     * 开始倒计时
     */
    function startCountdown() {
        // 先停止之前的倒计时
        stopCountdown();
        
        // 只有玩家自己出牌时才显示倒计时
        if (gameState.currentPlayer !== 0 || gameState.phase !== 'playing' || gameState.isGameOver) {
            return;
        }
        
        gameState.countdownValue = GAME_CONFIG.PLAY_TIMEOUT;
        updateCountdownDisplay();
        
        // 显示倒计时容器
        $('#countdown-container').show();
        
        // 启动定时器
        gameState.countdownTimer = setInterval(() => {
            gameState.countdownValue--;
            updateCountdownDisplay();
            
            // 检查是否超时
            if (gameState.countdownValue <= 0) {
                handleCountdownTimeout();
            }
        }, 1000);
    }
    
    /**
     * 停止倒计时
     */
    function stopCountdown() {
        if (gameState.countdownTimer) {
            clearInterval(gameState.countdownTimer);
            gameState.countdownTimer = null;
        }
        $('#countdown-container').hide();
        $('#countdown-container').removeClass('warning danger');
    }
    
    /**
     * 更新倒计时显示
     */
    function updateCountdownDisplay() {
        const $container = $('#countdown-container');
        const $value = $('#countdown-value');
        
        $value.text(gameState.countdownValue);
        
        // 更新样式状态
        $container.removeClass('warning danger');
        
        if (gameState.countdownValue <= GAME_CONFIG.DANGER_THRESHOLD) {
            $container.addClass('danger');
        } else if (gameState.countdownValue <= GAME_CONFIG.WARNING_THRESHOLD) {
            $container.addClass('warning');
        }
    }
    
    /**
     * 处理倒计时超时
     */
    function handleCountdownTimeout() {
        stopCountdown();
        
        if (gameState.lastPlayer === -1) {
            // 必须出牌时超时 - 尝试使用提示功能
            const player = gameState.players[0];
            let hintCards = aiFindFreePlay(player.cards);
            
            if (hintCards.length > 0) {
                showMessage('超时！自动出牌');
                executePlay(0, hintCards);
            } else {
                // 如果没有可出的牌（理论上不会发生），出最小的单张
                if (player.cards.length > 0) {
                    const sortedCards = [...player.cards].sort((a, b) => a.value - b.value);
                    executePlay(0, [sortedCards[0]]);
                }
            }
        } else {
            // 可以不出时超时 - 选择不出
            showMessage('超时！自动选择不出');
            $('#btn-pass').click();
        }
    }
    
    /**
     * ============================================
     * 按钮事件绑定
     * ============================================
     */
    
    // 开始游戏按钮
    $('#btn-start').on('click', function() {
        startGame();
    });
    
    // 叫地主按钮
    $('#btn-call-landlord').on('click', function() {
        if (gameState.phase !== 'calling_landlord' || gameState.currentPlayer !== 0) return;
        
        showMessage('你叫地主！');
        gameState.landlord = 0;
        
        setTimeout(() => {
            becomeLandlord(0);
        }, 1000);
    });
    
    // 不叫按钮
    $('#btn-no-call').on('click', function() {
        if (gameState.phase !== 'calling_landlord' || gameState.currentPlayer !== 0) return;
        
        showMessage('你不叫');
        gameState.callLandlordCount++;
        
        if (gameState.callLandlordCount >= 3) {
            showMessage('没有人叫地主，重新发牌');
            setTimeout(() => {
                startGame();
            }, 2000);
        } else {
            gameState.currentPlayer = (gameState.currentPlayer + 1) % 3;
            setTimeout(() => {
                startCallLandlord();
            }, 500);
        }
    });
    
    // 出牌按钮
    $('#btn-play').on('click', function() {
        if (gameState.phase !== 'playing' || gameState.currentPlayer !== 0 || gameState.isGameOver) return;
        
        if (gameState.selectedCards.length === 0) {
            showMessage('请先选择要出的牌！');
            return;
        }
        
        // 判断牌型
        const currentType = determineCardType(gameState.selectedCards);
        
        if (!currentType) {
            showMessage('无效的牌型！');
            return;
        }
        
        // 判断是否能压住
        let canPlay = false;
        
        if (gameState.lastPlayer === -1 || gameState.lastPlayer === 0) {
            // 自由出牌
            canPlay = true;
        } else {
            // 需要压牌
            canPlay = canBeat(gameState.selectedCards, gameState.lastPlayType);
        }
        
        if (!canPlay) {
            showMessage('出的牌必须大于上一手！');
            return;
        }
        
        // 停止倒计时
        stopCountdown();
        
        // 执行出牌
        executePlay(0, [...gameState.selectedCards]);
        
        // 清空选中
        gameState.selectedCards = [];
        $('.card.selected').removeClass('selected');
    });
    
    // 不出按钮
    $('#btn-pass').on('click', function() {
        if (gameState.phase !== 'playing' || gameState.currentPlayer !== 0 || gameState.isGameOver) return;
        
        if (gameState.lastPlayer === -1) {
            showMessage('你必须先出牌！');
            return;
        }
        
        // 停止倒计时
        stopCountdown();
        
        showMessage('你不出');
        
        // 记录不出
        gameState.players[0].playedCards = [];
        renderPlayedCards(0, true);
        
        // 清空选中
        gameState.selectedCards = [];
        $('.card.selected').removeClass('selected');
        
        // 下一个玩家
        gameState.currentPlayer = (gameState.currentPlayer + 1) % 3;
        
        setTimeout(() => {
            startPlaying();
        }, 1000);
    });
    
    // 提示按钮
    $('#btn-hint').on('click', function() {
        if (gameState.phase !== 'playing' || gameState.currentPlayer !== 0 || gameState.isGameOver) return;
        
        const player = gameState.players[0];
        let hintCards = [];
        
        // 清空之前的选中
        gameState.selectedCards = [];
        $('.card.selected').removeClass('selected');
        
        if (gameState.lastPlayer === -1 || gameState.lastPlayer === 0) {
            // 自由出牌提示
            hintCards = aiFindFreePlay(player.cards);
        } else {
            // 压牌提示
            hintCards = aiFindBeatPlay(player.cards, gameState.lastPlayType);
        }
        
        if (hintCards.length === 0) {
            showMessage('没有可出的牌，请选择不出');
            return;
        }
        
        // 选中提示的牌
        gameState.selectedCards = [...hintCards];
        
        // 更新UI显示选中状态
        $('#my-cards .card').each(function() {
            const $card = $(this);
            const value = parseInt($card.data('value'));
            const suit = $card.data('suit');
            
            const isSelected = hintCards.some(c => c.value === value && c.suit === suit);
            
            if (isSelected) {
                $card.addClass('selected');
            } else {
                $card.removeClass('selected');
            }
        });
        
        showMessage('已为您选择合适的牌');
    });
    
    // 重新开始按钮
    $('#btn-restart').on('click', function() {
        // 停止倒计时
        stopCountdown();
        
        // 移除所有玩家高亮
        $('.player-info').removeClass('current-turn');
        
        // 重置所有状态
        gameState.phase = 'idle';
        gameState.currentPlayer = 0;
        gameState.landlord = -1;
        gameState.deck = [];
        gameState.dipai = [];
        gameState.players = [
            { cards: [], playedCards: [], isAI: false },
            { cards: [], playedCards: [], isAI: true },
            { cards: [], playedCards: [], isAI: true }
        ];
        gameState.lastPlayer = -1;
        gameState.lastPlayedCards = [];
        gameState.lastPlayType = null;
        gameState.callLandlordCount = 0;
        gameState.selectedCards = [];
        gameState.isGameOver = false;
        
        // 重置UI
        $('.player-cards').empty();
        $('.played-cards').empty();
        $('#dipai-cards').empty();
        $('#center-played-cards').empty();
        $('#current-player-info').text('');
        $('.player-role').text('').removeClass('landlord');
        updateAllPlayerCardCounts();
        
        // 显示开始按钮
        $('.game-btn').hide();
        $('#btn-start').show();
        
        updateGameStatus('准备开始游戏');
        showMessage('准备开始新游戏');
    });
    
    /**
     * ============================================
     * 游戏入口
     * ============================================
     */
    
    function startGame() {
        // 初始化
        initDeck();
        shuffleDeck();
        
        // 清空UI
        $('.player-cards').empty();
        $('.played-cards').empty();
        $('#dipai-cards').empty();
        $('#center-played-cards').empty();
        $('.player-role').text('').removeClass('landlord');
        
        // 隐藏所有按钮，开始发牌
        $('.game-btn').hide();
        
        // 开始发牌
        dealCards();
    }
    
    // 页面加载完成后的初始化
    console.log('斗地主游戏已加载完成！点击"开始游戏"按钮开始游戏。');
    updateGameStatus('点击"开始游戏"按钮开始游戏');
});