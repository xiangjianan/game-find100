// 游戏配置
const CONFIG = {
    totalNumbers: 100,     // 总共需要点击的数字数量
    numLines: 8            // 切割线条数
};

// 游戏状态
let gameState = {
    currentNumber: 1,
    clickedNumbers: [],
    polygons: [],
    isPlaying: false,
    startTime: null,
    clickCount: 0,
    errorCount: 0
};

// DOM元素
const gameSvg = document.getElementById('gameSvg');
const currentNumEl = document.getElementById('currentNum');
const progressEl = document.getElementById('progress');
const totalEl = document.getElementById('total');
const resetBtn = document.getElementById('resetBtn');
const winModal = document.getElementById('winModal');

// 初始化游戏
function initGame() {
    gameState = {
        currentNumber: 1,
        clickedNumbers: [],
        polygons: [],
        isPlaying: false,
        startTime: null,
        clickCount: 0,
        errorCount: 0
    };
    
    currentNumEl.textContent = '1';
    progressEl.textContent = '0';
    totalEl.textContent = CONFIG.totalNumbers;
    winModal.classList.remove('show');
    
    gameSvg.innerHTML = '';
}

// 生成随机切割线
function generateCutLines(width, height) {
    const lines = [];
    
    // 生成随机直线（从矩形边缘到矩形边缘）
    for (let i = 0; i < CONFIG.numLines; i++) {
        // 随机选择起始边和结束边
        const startEdge = Math.floor(Math.random() * 4); // 0:上, 1:右, 2:下, 3:左
        const endEdge = Math.floor(Math.random() * 4);
        
        if (startEdge === endEdge) continue;
        
        let startX, startY, endX, endY;
        
        // 计算起始点
        switch(startEdge) {
            case 0: // 上边
                startX = Math.random() * width;
                startY = 0;
                break;
            case 1: // 右边
                startX = width;
                startY = Math.random() * height;
                break;
            case 2: // 下边
                startX = Math.random() * width;
                startY = height;
                break;
            case 3: // 左边
                startX = 0;
                startY = Math.random() * height;
                break;
        }
        
        // 计算结束点
        switch(endEdge) {
            case 0: // 上边
                endX = Math.random() * width;
                endY = 0;
                break;
            case 1: // 右边
                endX = width;
                endY = Math.random() * height;
                break;
            case 2: // 下边
                endX = Math.random() * width;
                endY = height;
                break;
            case 3: // 左边
                endX = 0;
                endY = Math.random() * height;
                break;
        }
        
        lines.push({ x1: startX, y1: startY, x2: endX, y2: endY });
    }
    
    return lines;
}

// 计算两条直线的交点
function lineIntersection(line1, line2) {
    const x1 = line1.x1, y1 = line1.y1, x2 = line1.x2, y2 = line1.y2;
    const x3 = line2.x1, y3 = line2.y1, x4 = line2.x2, y4 = line2.y2;
    
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < 0.0001) return null; // 平行或重合
    
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return {
            x: x1 + t * (x2 - x1),
            y: y1 + t * (y2 - y1)
        };
    }
    
    return null;
}

// 使用Voronoi图算法生成多边形区域
function generatePolygons(width, height) {
    const polygons = [];
    
    // 生成随机种子点
    const points = [];
    for (let i = 0; i < CONFIG.totalNumbers; i++) {
        points.push({
            x: Math.random() * width,
            y: Math.random() * height
        });
    }
    
    // 简化的Voronoi图生成
    // 使用网格采样方法为每个点分配区域
    const gridSize = 3;
    const grid = [];
    
    for (let x = 0; x <= width; x += gridSize) {
        for (let y = 0; y <= height; y += gridSize) {
            let minDist = Infinity;
            let nearestPoint = 0;
            
            for (let i = 0; i < points.length; i++) {
                const dist = Math.sqrt(
                    Math.pow(x - points[i].x, 2) +
                    Math.pow(y - points[i].y, 2)
                );
                if (dist < minDist) {
                    minDist = dist;
                    nearestPoint = i;
                }
            }
            
            grid.push({ x, y, region: nearestPoint });
        }
    }
    
    // 确保边界点也被分配
    const boundaryPoints = [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: 0, y: height },
        { x: width, y: height }
    ];
    
    for (const bp of boundaryPoints) {
        let minDist = Infinity;
        let nearestPoint = 0;
        
        for (let i = 0; i < points.length; i++) {
            const dist = Math.sqrt(
                Math.pow(bp.x - points[i].x, 2) +
                Math.pow(bp.y - points[i].y, 2)
            );
            if (dist < minDist) {
                minDist = dist;
                nearestPoint = i;
            }
        }
        
        grid.push({ x: bp.x, y: bp.y, region: nearestPoint });
    }
    
    // 为每个区域生成多边形
    for (let i = 0; i < points.length; i++) {
        const regionPoints = grid.filter(p => p.region === i);
        
        if (regionPoints.length === 0) continue;
        
        // 计算凸包作为多边形
        const hull = convexHull(regionPoints);
        
        if (hull.length >= 3) {
            // 计算多边形中心
            let centerX = 0, centerY = 0;
            hull.forEach(p => { centerX += p.x; centerY += p.y; });
            centerX /= hull.length;
            centerY /= hull.length;
            
            polygons.push({
                number: i + 1,
                points: hull,
                center: { x: centerX, y: centerY }
            });
        }
    }
    
    return polygons;
}

// 凸包算法 (Graham扫描)
function convexHull(points) {
    if (points.length < 3) return points;
    
    // 找到最下方的点（y最小，如果相同则x最小）
    let start = points[0];
    for (let i = 1; i < points.length; i++) {
        if (points[i].y < start.y || 
            (points[i].y === start.y && points[i].x < start.x)) {
            start = points[i];
        }
    }
    
    // 按极角排序
    const sorted = points.filter(p => p !== start).sort((a, b) => {
        const angleA = Math.atan2(a.y - start.y, a.x - start.x);
        const angleB = Math.atan2(b.y - start.y, b.x - start.x);
        if (angleA === angleB) {
            const distA = Math.pow(a.x - start.x, 2) + Math.pow(a.y - start.y, 2);
            const distB = Math.pow(b.x - start.x, 2) + Math.pow(b.y - start.y, 2);
            return distA - distB;
        }
        return angleA - angleB;
    });
    
    // Graham扫描
    const hull = [start];
    for (const point of sorted) {
        while (hull.length > 1) {
            const top = hull[hull.length - 1];
            const second = hull[hull.length - 2];
            const cross = (top.x - second.x) * (point.y - second.y) - 
                          (top.y - second.y) * (point.x - second.x);
            if (cross <= 0) {
                hull.pop();
            } else {
                break;
            }
        }
        hull.push(point);
    }
    
    return hull;
}

// 渲染多边形
function renderPolygons() {
    const width = gameSvg.clientWidth;
    const height = gameSvg.clientHeight;
    
    gameSvg.innerHTML = '';
    
    gameState.polygons.forEach(poly => {
        // 创建多边形路径
        const pathData = poly.points.map((p, i) => 
            `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
        ).join(' ') + ' Z';
        
        // 创建多边形元素
        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        polygon.setAttribute('d', pathData);
        polygon.setAttribute('class', 'polygon');
        polygon.dataset.number = poly.number;
        
        polygon.addEventListener('click', (e) => handlePolygonClick(poly.number, polygon));
        
        gameSvg.appendChild(polygon);
        
        // 创建数字文本
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', poly.center.x);
        text.setAttribute('y', poly.center.y);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'middle');
        text.setAttribute('class', 'polygon-text');
        text.textContent = poly.number;
        
        gameSvg.appendChild(text);
    });
}

// 处理多边形点击
function handlePolygonClick(number, element) {
    if (!gameState.isPlaying) {
        return;
    }
    
    if (gameState.clickedNumbers.includes(number)) {
        return; // 已经点击过的
    }
    
    gameState.clickCount++;
    
    if (number === gameState.currentNumber) {
        // 正确点击
        element.classList.add('clicked');
        gameState.clickedNumbers.push(number);
        gameState.currentNumber++;
        
        currentNumEl.textContent = gameState.currentNumber;
        progressEl.textContent = gameState.clickedNumbers.length;
        
        // 检查是否通关
        if (gameState.clickedNumbers.length === CONFIG.totalNumbers) {
            endGame(true);
        }
    } else {
        // 错误点击
        gameState.errorCount++;
        element.classList.add('shake');
        setTimeout(() => {
            element.classList.remove('shake');
        }, 500);
    }
}

// 开始游戏
function startGame() {
    initGame();
    gameState.isPlaying = true;
    gameState.startTime = Date.now();
    
    const width = gameSvg.clientWidth;
    const height = gameSvg.clientHeight;
    
    // 生成多边形
    gameState.polygons = generatePolygons(width, height);
    
    // 确保有足够的多边形
    while (gameState.polygons.length < CONFIG.totalNumbers) {
        gameState.polygons = generatePolygons(width, height);
    }
    
    // 只保留前CONFIG.totalNumbers个多边形
    gameState.polygons = gameState.polygons.slice(0, CONFIG.totalNumbers);
    
    renderPolygons();
}

// 结束游戏
function endGame(won) {
    gameState.isPlaying = false;
    
    if (won) {
        const endTime = Date.now();
        const totalTime = Math.floor((endTime - gameState.startTime) / 1000);
        
        document.getElementById('finalTime').textContent = totalTime;
        document.getElementById('finalClicks').textContent = gameState.clickCount;
        document.getElementById('finalErrors').textContent = gameState.errorCount;
        
        setTimeout(() => {
            winModal.classList.add('show');
        }, 500);
    }
}

// 重置游戏
function resetGame() {
    startGame();
}

// 事件监听
resetBtn.addEventListener('click', resetGame);

// 页面加载时自动开始游戏
window.addEventListener('DOMContentLoaded', startGame);

// 窗口大小改变时重新渲染
window.addEventListener('resize', () => {
    if (gameState.isPlaying) {
        const width = gameSvg.clientWidth;
        const height = gameSvg.clientHeight;
        gameState.polygons = generatePolygons(width, height);
        gameState.polygons = gameState.polygons.slice(0, CONFIG.totalNumbers);
        renderPolygons();
    }
});

// 初始化
initGame();
