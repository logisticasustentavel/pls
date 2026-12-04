// Inicialização Lucide Icons
lucide.createIcons();

// Elements
const loadingStatus = document.getElementById('loading-status');
const globalLoader = document.getElementById('global-loader');
const navBtns = document.querySelectorAll('.nav-btn');
const screens = document.querySelectorAll('.screen');
const themeBtns = document.querySelectorAll('.theme-btn');
const htmlEl = document.documentElement;
const activeFiltersContainer = document.getElementById('active-filters-container');
const activeFiltersBadges = document.getElementById('active-filters-badges');
const btnClearFilters = document.getElementById('btn-clear-filters-sidebar');

var rawData = [];
var charts = {};
var mapChart = null;
var wordCloudChart = null;
var geoJsonData = null;

// Variáveis para Indicadores
var indicadoresData = [];
var indicadoresFilters = { Eixo: '', Fonte: '', Categoria: '', Busca: '' };
var indPagination = { currentPage: 1, pageSize: 20 };
var gapFilterMode = 'all';
var monitoringRecords = [];

// ==========================================
// STATE MANAGEMENT & CROSS FILTERING
// ==========================================
const GlobalState = {
    filters: {
        'Eixo': null,
        'Estado': null,
        'Órgão': null,
        'Unidade': null
    },
    tableFilters: {
        'Eixo': '',
        'Estado': '',
        'Órgão': '',
        'Unidade': '',
        'Iniciativa consolidada': ''
    },
    pagination: {
        currentPage: 1,
        pageSize: 50
    },
    specialFilters: {
        'UnidadeGroup': null // 'MPU' or 'Outros'
    },
    // Removendo defaultEixoColors para ler direto do CSS (proporciona adaptação temática)
    customColors: {}, // Mapeamento Eixo -> Hex
    fontSize: 12,
    zoomLevel: 100,
    showLabels: true,
    plsWorkflow: {
        currentStep: 1,
        selectedEixos: [], // ['Energia Elétrica', 'Água']
        actions: [], // [{ id, eixo, nome, descricao, indicadores: [] }]
        focalPoints: {} // { 'Engenharia e Manutenção': 'Nome do Ponto Focal' }
    },

    setFilter(key, value) {
        if (this.filters[key] === value) {
            this.filters[key] = null; // Toggle off if clicked again
        } else {
            this.filters[key] = value;
        }
        this.pagination.currentPage = 1; // Reset pagination on filter change
        this.updateUI();
        processAndRender();
    },

    setTableFilter(key, value) {
        this.tableFilters[key] = value.toLowerCase();
        this.pagination.currentPage = 1;
        renderTable();
    },

    clearGlobalFilters() {
        this.filters = { 'Eixo': null, 'Estado': null, 'Órgão': null, 'Unidade': null };
        this.specialFilters.UnidadeGroup = null;
        this.pagination.currentPage = 1;
        this.updateUI();
        processAndRender();
    },

    getFilteredData() {
        return rawData.filter(row => {
            if (this.filters['Eixo'] && row['Eixo'] !== this.filters['Eixo']) return false;
            if (this.filters['Estado'] && row['Estado'] !== this.filters['Estado']) return false;
            if (this.filters['Órgão'] && row['Órgão'] !== this.filters['Órgão']) return false;
            if (this.filters['Unidade'] && row['Unidade'] !== this.filters['Unidade']) return false;
            
            if (this.specialFilters['UnidadeGroup']) {
                const orgao = String(row['Órgão'] || '').toUpperCase().trim();
                const unidade = String(row['Unidade'] || '').toUpperCase().trim();
                const isMPU = orgao.includes('MPU') || orgao.includes('MPF') || orgao.includes('MPT') || orgao.includes('MPM') || orgao.includes('CNMP') || unidade === 'ESMPU';
                
                if (this.specialFilters['UnidadeGroup'] === 'ESMPU' && unidade !== 'ESMPU') return false;
                if (this.specialFilters['UnidadeGroup'] === 'MPU' && !isMPU) return false;
                if (this.specialFilters['UnidadeGroup'] === 'Outros' && isMPU) return false;
            }
            return true;
        });
    },

    getTableFilteredData(baseData) {
        return baseData.filter(row => {
            for (let tKey in this.tableFilters) {
                const term = this.tableFilters[tKey];
                if (term) {
                    const cellValue = String(row[tKey] || '').toLowerCase();
                    if (!cellValue.includes(term)) return false;
                }
            }
            const globalTerm = document.getElementById('table-search').value.toLowerCase();
            if (globalTerm) {
                const matchesGlobal = Object.values(row).some(val => String(val).toLowerCase().includes(globalTerm));
                if (!matchesGlobal) return false;
            }
            return true;
        });
    },

    updateUI() {
        let active = Object.entries(this.filters)
            .filter(([k, v]) => v !== null)
            .map(([k, v]) => [k, v]);
        
        // Incluir filtros especiais (MPU/Outros) na visualização
        if (this.specialFilters.UnidadeGroup) {
            active.push(['Grupo', this.specialFilters.UnidadeGroup]);
        }

        if (active.length === 0) {
            activeFiltersContainer.style.display = 'none';
        } else {
            activeFiltersContainer.style.display = 'block';
            activeFiltersBadges.innerHTML = active.map(([k, v]) =>
                `<div class="filter-badge" style="background: var(--accent); color: var(--bg-main); padding: 6px 10px; border-radius: 8px; font-size: 0.75rem; display: flex; align-items: center; justify-content: space-between; width: 100%; margin-bottom: 4px;">
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 140px;">${k}: <strong>${v}</strong></span>
                    <i data-lucide="x" style="width: 14px; cursor: pointer; flex-shrink: 0;" onclick="GlobalState.clearSpecificFilter('${k}')"></i>
                 </div>`
            ).join('');
            lucide.createIcons();
        }
    },
    
    clearSpecificFilter(key) {
        if (key === 'Grupo') {
            this.specialFilters.UnidadeGroup = null;
            document.querySelectorAll('.quick-btn').forEach(b => b.classList.remove('active'));
        } else {
            this.filters[key] = null;
        }
        this.updateUI();
        processAndRender();
    }
};

// ==========================================
// UTILS & ANIMATIONS
// ==========================================
function getCssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

window.onerror = function(msg, url, lineNo, columnNo, error) {
    console.error('Error: ' + msg + '\nScript: ' + url + '\nLine: ' + lineNo + '\nColumn: ' + columnNo + '\nStackTrace: ' + (error ? error.stack : ''));
    if (loadingStatus) {
        loadingStatus.textContent = "Erro na aplicação: " + msg;
        loadingStatus.style.color = "#ff4444";
    }
    return false;
};

function hexToRGBA(color, alpha) {
    if (!color) return `rgba(0,0,0,${alpha})`;
    
    // Se já for rgba ou rgb
    if (color.startsWith('rgb')) {
        return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
    }

    // Se for hex
    if (color.startsWith('#')) {
        const r = parseInt(color.slice(1, 3), 16);
        const g = parseInt(color.slice(3, 5), 16);
        const b = parseInt(color.slice(5, 7), 16);
        return `rgba(${isNaN(r) ? 0 : r}, ${isNaN(g) ? 0 : g}, ${isNaN(b) ? 0 : b}, ${alpha})`;
    }
    
    return `rgba(0,0,0,${alpha})`;
}

function colorToHex(color) {
    if (!color) return '#000000';
    if (color.startsWith('#')) return color;
    if (color.startsWith('rgb')) {
        const rgb = color.match(/\d+/g);
        if (!rgb || rgb.length < 3) return '#000000';
        return "#" + ((1 << 24) + (parseInt(rgb[0]) << 16) + (parseInt(rgb[1]) << 8) + parseInt(rgb[2])).toString(16).slice(1).toUpperCase();
    }
    return '#000000';
}

function getThemeColors(labels) { 
    if (!labels || labels.length === 0) {
        return [getCssVar('--chart-color-1'), getCssVar('--chart-color-2'), getCssVar('--chart-color-3'), getCssVar('--chart-color-4'), getCssVar('--chart-color-5')];
    }
    // Retorna as cores mapeadas para os labels (Eixos) fornecidos
    return labels.map(label => GlobalState.customColors[label] || getCssVar('--accent'));
}

function initLegend() {
    const legendContainer = document.getElementById('legend-controls');
    if (!legendContainer) return;

    const eixos = [...new Set(rawData.map(d => d['Eixo']))].filter(Boolean).sort();
    const defaultColors = [getCssVar('--chart-color-1'), getCssVar('--chart-color-2'), getCssVar('--chart-color-3'), getCssVar('--chart-color-4'), getCssVar('--chart-color-5')];

    legendContainer.innerHTML = '';
    eixos.forEach((eixo, idx) => {
        // Cores padrão para eixos específicos vindas do CSS
        const cssMap = {
            'Energia Elétrica': '--color-energia',
            'Resíduos': '--color-residuos',
            'Água': '--color-agua'
        };

        const fallbackHex = {
            'Energia Elétrica': '#EBC06D',
            'Resíduos': '#95A5A6',
            'Água': '#3498DB'
        };

        if (!GlobalState.customColors[eixo]) {
            if (cssMap[eixo]) {
                let colorVar = getCssVar(cssMap[eixo]);
                GlobalState.customColors[eixo] = colorVar ? colorVar : fallbackHex[eixo];
            } else {
                GlobalState.customColors[eixo] = defaultColors[idx % defaultColors.length];
            }
        }

        const item = document.createElement('div');
        item.className = 'legend-item';
        // Garantir valor hex para o input type color
        const hexVal = colorToHex(GlobalState.customColors[eixo]);
        item.innerHTML = `
            <input type="color" value="${hexVal}" data-eixo="${eixo}">
            <span title="${eixo}">${eixo}</span>
        `;
        
        const input = item.querySelector('input');
        input.addEventListener('change', (e) => {
            GlobalState.customColors[eixo] = e.target.value;
            // Para manter a cor persistente MESMO se trocar de tema, vamos marcar como "custo"
            GlobalState.isCustomized = GlobalState.isCustomized || {};
            GlobalState.isCustomized[eixo] = true;
            updateAllChartsColors();
            processAndRender();
        });

        legendContainer.appendChild(item);
    });
}

function animateValue(id, start, end, duration) {
    const obj = document.getElementById(id);
    if (!obj) return;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start).toLocaleString();
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// ==========================================
// DATA LOADING
// ==========================================
function sanitizeRawData(rows) {
    const clean = rows.map(r => {
        let eixo = String(r['Eixo'] || '').replace(/\s+/g, ' ').trim();
        if (eixo.toLowerCase() === 'energia elétrica') eixo = 'Energia Elétrica';
        let cons = String(r['Iniciativa consolidada'] || '').replace(/\s+/g, ' ').trim();
        cons = cons.replace(/sistemas \/equipamentos/gi, 'sistemas/equipamentos').replace(/eficiencia/gi, 'eficiência');
        if (/^Captação e aproveitamento de águas pluviais/i.test(cons)) {
            cons = 'Captação e aproveitamento de águas pluviais para fins não potáveis';
        }
        if (/^Reuso de água/i.test(cons)) {
            cons = 'Reúso de água para fins não potáveis';
        }
        return {
            ...r,
            'Eixo': eixo,
            'Estado': String(r['Estado'] || '').replace(/\s+/g, ' ').trim(),
            'Unidade': String(r['Unidade'] || '').replace(/\s+/g, ' ').trim(),
            'Iniciativa BRUTA': String(r['Iniciativa BRUTA'] || '').replace(/\s+/g, ' ').trim(),
            'Iniciativa consolidada': cons,
            'Órgão': String(r['Órgão'] || '').replace(/\s+/g, ' ').trim()
        };
    });

    // Garantir que as 10 ações do PLS da ESMPU (Relatório 11) estejam sempre presentes
    const hasEsmpu = clean.some(d => String(d['Unidade']).toUpperCase() === 'ESMPU');
    if (!hasEsmpu) {
        const esmpuRows = [
            { Eixo: 'Água', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Instalar redutor de pressão nas torneiras dos andares mais baixos.', 'Iniciativa consolidada': 'Adequação/substituição de sistemas/equipamentos visando maior eficiência hidráulica', 'Órgão': 'MPU' },
            { Eixo: 'Água', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Utilizar irrigador automático nos jardins do térreo.', 'Iniciativa consolidada': 'Adequação/substituição de sistemas/equipamentos visando maior eficiência hidráulica', 'Órgão': 'MPU' },
            { Eixo: 'Resíduos', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Incentivar o uso de utensílios duráveis (copos, canecas, xícaras) para o público interno obrigatoriamente e para o público externo; campanha voltada para o público externo.', 'Iniciativa consolidada': 'Campanhas educativas e de conscientização sobre redução, separação e destinação adequada de resíduos', 'Órgão': 'MPU' },
            { Eixo: 'Resíduos', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Configurar todas as impressoras para impressão frente e verso.', 'Iniciativa consolidada': 'Ações para redução da geração de resíduos', 'Órgão': 'MPU' },
            { Eixo: 'Resíduos', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Instruir processo para viabilizar a contratação do PGRS.', 'Iniciativa consolidada': 'Ações para redução da geração de resíduos', 'Órgão': 'MPU' },
            { Eixo: 'Resíduos', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Promover campanhas educativas internas (cartazes, e-mail, eventos). Divulgar orientações sobre resíduos especiais (pilhas, eletrônicos etc.).', 'Iniciativa consolidada': 'Campanhas educativas e de conscientização sobre redução, separação e destinação adequada de resíduos', 'Órgão': 'MPU' },
            { Eixo: 'Energia Elétrica', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Inserir exigência de eficiência energética mínima nos termos de referência, sempre que possível.', 'Iniciativa consolidada': 'Gestão de contratos e compras sustentáveis com a inclusão de critérios ambientais para aquisição de equipamentos de maior eficiência energética em contratações', 'Órgão': 'MPU' },
            { Eixo: 'Energia Elétrica', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Instalar sensor de presença e fotovoltaico na garagem.', 'Iniciativa consolidada': 'Adequação/substituição de sistemas/equipamentos visando maior eficiência energética', 'Órgão': 'MPU' },
            { Eixo: 'Energia Elétrica', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Individualizar circuito de iluminação comum para permitir escolha de lâmpadas pontuais.', 'Iniciativa consolidada': 'Adequação/substituição de sistemas/equipamentos visando maior eficiência energética', 'Órgão': 'MPU' },
            { Eixo: 'Energia Elétrica', Estado: 'DF', Unidade: 'ESMPU', 'Iniciativa BRUTA': 'Conscientizar o público interno sobre a necessidade de desligar luminárias, ar-condicionado e computador, sempre que possível.', 'Iniciativa consolidada': 'Campanhas de uso racional de energia elétrica', 'Órgão': 'MPU' }
        ];
        clean.push(...esmpuRows);
    }
    return clean;
}

async function loadData() {
    try {
        const response = await fetch('Iniciativas_Consolidadas_20260309_v03.xlsx?v=' + Date.now());
        if (!response.ok) {
            if (response.status === 404) throw new Error("Arquivo Excel não encontrado.");
            throw new Error(`Erro ao buscar arquivo: ${response.status} ${response.statusText}`);
        }
        
        const buffer = await response.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        
        if (!workbook.SheetNames.length) throw new Error("O arquivo Excel parece estar vazio.");
        
        rawData = sanitizeRawData(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]));

        loadingStatus.textContent = "Processando Excel...";
        initLegend(); // Inicializa cores dinâmicas dos eixos
        processAndRender();
        initDiagnosticoESMPU();
        initMonitoringModule();

        loadingStatus.textContent = "Processando Indicadores...";
        try {
            const indRes = await fetch('indicadores_normalizado.xlsx?v=' + Date.now());
            if (indRes.ok) {
                const indBuffer = await indRes.arrayBuffer();
                const indWb = XLSX.read(indBuffer, { type: 'array' });
                
                const sheetIndicadores = XLSX.utils.sheet_to_json(indWb.Sheets['Indicadores'] || indWb.Sheets[indWb.SheetNames[0]]);
                const sheetFontes = indWb.Sheets['Fontes'] ? XLSX.utils.sheet_to_json(indWb.Sheets['Fontes']) : [];
                const sheetEixos = indWb.Sheets['Eixos'] ? XLSX.utils.sheet_to_json(indWb.Sheets['Eixos']) : [];
                
                const mapFontes = {};
                sheetFontes.forEach(f => mapFontes[f.fonte_id] = f.Fonte);
                const mapEixos = {};
                sheetEixos.forEach(e => mapEixos[e.eixo_id] = e.nome_eixo);
                
                indicadoresData = sheetIndicadores.map(ind => ({
                    id: ind.indicador_id,
                    nome: ind.nome_indicador || ind.Nome || '',
                    eixo: mapEixos[ind.eixo_id] || ind.Eixo || 'N/A',
                    fonte: mapFontes[ind.fonte_id] || ind.Fonte || 'N/A',
                    requisitos: ind.requisitos || ind.Requisitos || '',
                    categoria: ind.categoria || ind.Categoria || ''
                }));
                
                initIndicadores();
                initMontePls();
            }
        } catch(e) {
            console.warn("Aviso: Falha ao carregar indicadores_normalizado.xlsx", e);
        }

        loadingStatus.textContent = "Dados Prontos!";
        
        // Premium Fade Out
        setTimeout(() => {
            if (globalLoader) {
                globalLoader.classList.add('fade-out');
                setTimeout(() => globalLoader.style.display = 'none', 600);
            }
        }, 800);

    } catch (error) {
        console.error("Critical Error Load Excel:", error);
        loadingStatus.textContent = "Erro crítico: " + error.message + " (Verifique o Console)";
        loadingStatus.style.color = "#ff4444";
        
        // Dica amigável se for erro de CORS/Network
        if (error.message.includes('fetch') || error.message.includes('NetworkError')) {
             loadingStatus.innerHTML += "<br><small style='font-size: 0.8rem;'>Dica: Use o 'iniciar_painel.bat' para rodar o servidor local.</small>";
        }
    }

    try {
        const mapRes = await fetch('br-all.geo.json');
        if (mapRes.ok) {
            geoJsonData = await mapRes.json();
            echarts.registerMap('BR', geoJsonData);
            processAndRender();
        }
    } catch (error) {
        console.warn("Could not load highcharts geojson:", error);
    }

    // V05: Suporte a deep-link (?view=apresentacao | guia | rateio | pls-etapa4)
    try {
        const viewParam = new URLSearchParams(window.location.search).get('view');
        if (viewParam === 'apresentacao') {
            setTimeout(() => openPresentationModal('matriz'), 250);
        } else if (viewParam === 'guia') {
            setTimeout(() => openPresentationModal('guia'), 250);
        } else if (viewParam === 'rateio') {
            setTimeout(() => {
                document.querySelector('[data-target="screen-desafios"]')?.click();
                switchSimulatorTab('rateio');
                setTimeout(() => document.getElementById('sim-pane-rateio')?.scrollIntoView({ behavior: 'instant', block: 'center' }), 150);
            }, 250);
        } else if (viewParam === 'pls-etapa4') {
            setTimeout(() => {
                loadPlsModelESMPU(true);
                setPlsStep(4);
            }, 250);
        }
    } catch (e) { /* Ignore */ }
}

// ==========================================
// REGISTRO GLOBAL E CONFIG PLUGINS CHARTJS
// ==========================================
Chart.register(ChartDataLabels);
Chart.defaults.set('plugins.datalabels', {
    color: (context) => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';
        return isDark ? '#ffffff' : '#2c3e50';
    },
    font: { weight: 'bold', size: () => GlobalState.fontSize },
    formatter: Math.round,
    display: (context) => GlobalState.showLabels && context.dataset.data[context.dataIndex] > 0
});

Object.values(charts).forEach(c => {
    if (c.destroy) c.destroy();
});
charts = {};

// ==========================================
// CHARTS LOGIC
// ==========================================
function updateAllChartsColors() {
    // Se trocou o tema, precisamos atualizar as cores que NÃO foram customizadas manualmente
    const eixos = [...new Set(rawData.map(d => d['Eixo']))].filter(Boolean).sort();
    const defaultColors = [getCssVar('--chart-color-1'), getCssVar('--chart-color-2'), getCssVar('--chart-color-3'), getCssVar('--chart-color-4'), getCssVar('--chart-color-5')];
    const cssMap = { 'Energia Elétrica': '--color-energia', 'Resíduos': '--color-residuos', 'Água': '--color-agua' };

    const fallbackHex = { 'Energia Elétrica': '#EBC06D', 'Resíduos': '#95A5A6', 'Água': '#3498DB' };

    eixos.forEach((eixo, idx) => {
        if (!GlobalState.isCustomized || !GlobalState.isCustomized[eixo]) {
            if (cssMap[eixo]) {
                let colorVar = getCssVar(cssMap[eixo]);
                GlobalState.customColors[eixo] = colorVar ? colorVar : fallbackHex[eixo];
            } else {
                GlobalState.customColors[eixo] = defaultColors[idx % defaultColors.length];
            }
            // Atualizar o input de cor se existir (Garantir valor hex)
            const input = document.querySelector(`input[data-eixo="${eixo}"]`);
            if (input) input.value = colorToHex(GlobalState.customColors[eixo]);
        }
    });

    for (let key in charts) {
        const chart = charts[key];
        // Pular se for ECharts (como o heatmap)
        if (chart.setOption) continue;
        
        const labels = chart.data.labels;
        const colors = getThemeColors(labels);
        
        if (key === 'diagEixos' || key === 'diagResiduos' || key === 'diagAgua' || key === 'diagEnergia' || key === 'coletaGravimetria') {
            if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) {
                chart.options.plugins.legend.labels.color = getCssVar('--text-main');
            }
            if (chart.options.scales && chart.options.scales.x) {
                chart.options.scales.x.ticks.color = getCssVar('--text-muted');
                if (chart.options.scales.x.grid) chart.options.scales.x.grid.color = getCssVar('--border-glass');
            }
            if (chart.options.scales && chart.options.scales.y) {
                chart.options.scales.y.ticks.color = getCssVar('--text-muted');
                if (chart.options.scales.y.grid) chart.options.scales.y.grid.color = getCssVar('--border-glass');
            }
            chart.update();
            continue;
        }

        chart.data.datasets.forEach(dataset => {
            if (key === 'coverEixos' || key === 'fullEixos' || key === 'indicadoresEixos') {
                // A cor de cada fatia ou barra depende especificamente da label e da escala estratégica
                dataset.backgroundColor = labels.map(label => GlobalState.customColors[label] || colors[0]);
            } else if (key === 'fullUnidades') {
                dataset.backgroundColor = getCssVar('--accent');
            } else if (key === 'pareto') {
                dataset.backgroundColor = labels.map(u => u === 'ESMPU' ? '#e74c3c' : getCssVar('--accent'));
            } else if (dataset.label && GlobalState.customColors[dataset.label]) {
                // Gráficos empilhados usam o dataset.label como nome de Eixo
                dataset.backgroundColor = GlobalState.customColors[dataset.label];
            } else {
                // Outros recebem paleta rotacionada
                dataset.backgroundColor = colors;
            }
            dataset.borderColor = getCssVar('--bg-main');
        });
        if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) chart.options.plugins.legend.labels.color = getCssVar('--text-main');
        if (chart.options.scales && chart.options.scales.x) {
            chart.options.scales.x.ticks.color = getCssVar('--text-muted');
            chart.options.scales.x.grid.color = getCssVar('--border-glass');
        }
        if (chart.options.scales?.y) {
            chart.options.scales.y.ticks.color = getCssVar('--text-muted');
            chart.options.scales.y.grid.color = getCssVar('--border-glass');
        }
        chart.update();
    }
    // Update ECharts
    if (mapChart) updateMapColors();
    if (wordCloudChart) renderWordCloud(GlobalState.getFilteredData());
    if (charts.heatmap) renderHeatmap(GlobalState.getFilteredData());
}

function createOrUpdateChart(canvasId, type, labels, data, chartKey, filterField, axisConf = {}) {
    const el = document.getElementById(canvasId);
    if (!el) return;
    const ctx = el.getContext('2d');
    const colors = getThemeColors();

    if (charts[chartKey]) {
        charts[chartKey].data.labels = labels;
        if (typeof data[0] === 'object' && data[0] !== null) {
            charts[chartKey].data.datasets = data;
        } else {
            charts[chartKey].data.datasets[0].data = data;
            // Garantir que cores customizadas sejam aplicadas na atualização
            if (axisConf.customDatasetColors) {
                charts[chartKey].data.datasets[0].backgroundColor = axisConf.customDatasetColors;
            } else {
                charts[chartKey].data.datasets[0].backgroundColor = colors;
            }
        }
        charts[chartKey].update();
        return;
    }

    const config = {
        type: type,
        data: {
            labels: labels,
            datasets: (typeof data[0] === 'object' && data[0] !== null) ? data : [{ 
                label: 'Iniciativas',
                data: data, 
                backgroundColor: axisConf.customDatasetColors || colors, 
                borderWidth: 1, 
                borderColor: getCssVar('--bg-main'), 
                borderRadius: type === 'bar' ? 4 : 0 
            }]
        },
        options: {
            responsive: true, 
            maintainAspectRatio: false,
            onClick: (e, elements) => {
                if (elements.length > 0) {
                    const idx = elements[0].index;
                    const dsIdx = elements[0].datasetIndex;
                    const label = charts[chartKey].data.labels[idx];
                    
                    if (Array.isArray(data[0]) && typeof data[0] === 'object' && charts[chartKey].data.datasets[dsIdx].label) {
                        GlobalState.setFilter('Eixo', charts[chartKey].data.datasets[dsIdx].label);
                    }
                    
                    GlobalState.setFilter(filterField, label);
                }
            },
            plugins: {
                legend: { 
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                    titleColor: '#000',
                    bodyColor: '#000',
                    borderColor: 'rgba(0,0,0,0.1)',
                    borderWidth: 1,
                    padding: 12,
                    displayColors: true,
                    boxPadding: 6,
                    usePointStyle: true
                },
                datalabels: {
                    color: (context) => {
                        if (axisConf.plugins && axisConf.plugins.datalabels && axisConf.plugins.datalabels.color) {
                            return axisConf.plugins.datalabels.color;
                        }
                        const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';
                        return isDark ? '#ffffff' : '#2c3e50';
                    },
                    font: { weight: 'bold', size: () => GlobalState.fontSize },
                    formatter: Math.round,
                    display: (context) => {
                        if (!GlobalState.showLabels) return false;
                        const val = context.dataset.data[context.dataIndex];
                        if (!val || val <= 0) return false;
                        
                        // Ocultação inteligente para modo banca/empilhado
                        if (axisConf.scales && axisConf.scales.x && axisConf.scales.x.stacked) {
                            if (val < 5) return false; // muito espremido
                        }
                        return true;
                    },
                    anchor: (axisConf.plugins && axisConf.plugins.datalabels && axisConf.plugins.datalabels.anchor) || 'center',
                    align: (axisConf.plugins && axisConf.plugins.datalabels && axisConf.plugins.datalabels.align) || 'center'
                }
            },
            scales: axisConf.scales || {},
            indexAxis: axisConf.indexAxis || 'x'
        },
        plugins: [ChartDataLabels]
    };
    

    charts[chartKey] = new Chart(ctx, config);
}

const mapStateNames = {
    'AC': 'Acre', 'AL': 'Alagoas', 'AP': 'Amapá', 'AM': 'Amazonas', 'BA': 'Bahia', 'CE': 'Ceará', 'DF': 'Distrito Federal', 'ES': 'Espírito Santo', 'GO': 'Goiás', 'MA': 'Maranhão', 'MT': 'Mato Grosso', 'MS': 'Mato Grosso do Sul', 'MG': 'Minas Gerais', 'PA': 'Pará', 'PB': 'Paraíba', 'PR': 'Paraná', 'PE': 'Pernambuco', 'PI': 'Piauí', 'RJ': 'Rio de Janeiro', 'RN': 'Rio Grande do Norte', 'RS': 'Rio Grande do Sul', 'RO': 'Rondônia', 'RR': 'Roraima', 'SC': 'Santa Catarina', 'SP': 'São Paulo', 'SE': 'Sergipe', 'TO': 'Tocantins'
};

function processAndRender() {
    const data = GlobalState.getFilteredData();

    // Update KPIs with animation
    const oldTotal = parseInt(document.getElementById('kpi-total').textContent) || 0;
    animateValue('kpi-total', oldTotal, data.length, 1000);

    const countEixos = countBy(data, 'Eixo');
    const oldEixos = parseInt(document.getElementById('kpi-eixos').textContent) || 0;
    animateValue('kpi-eixos', oldEixos, countEixos.length, 1000);

    const countEstados = countBy(data, 'Estado');
    const countUnidades = countBy(data, 'Unidade');
    
    // Novos KPIs
    const uniqueStates = [...new Set(data.map(d => d['Estado']))].filter(Boolean).length;
    const uniqueUnits = [...new Set(data.map(d => d['Unidade']))].filter(Boolean).length;
    animateValue('kpi-estados-count', 0, uniqueStates, 1000);
    animateValue('kpi-orgaos-count', 0, uniqueUnits, 1000);

    // Preparar Dados Empilhados para Estados (Garantir que os datasets existam mesmo sem dados)
    const top5States = countEstados.slice(0, 5).map(x => x[0]);
    const eixosList = countEixos.map(x => x[0]);
    
    const stackedData = eixosList.map((eixo, i) => ({
        label: eixo,
        data: top5States.map(state => data.filter(d => d['Estado'] === state && d['Eixo'] === eixo).length),
        backgroundColor: GlobalState.customColors[eixo] || getThemeColors()[i % 5],
        stack: 'stack0'
    }));

    const barOptions = {
        scales: {
            x: { stacked: true, ticks: { color: getCssVar('--text-muted') }, grid: { color: getCssVar('--border-glass') } },
            y: { stacked: true, ticks: { color: getCssVar('--text-muted') }, grid: { color: getCssVar('--border-glass') } }
        },
        plugins: { 
            legend: { display: false },
            datalabels: {
                anchor: 'center',
                align: 'center',
                color: '#ffffff'
            }
        }
    };
    const horizontalBarOptions = { 
        indexAxis: 'y', 
        scales: barOptions.scales, 
        plugins: { 
            ...barOptions.plugins,
            datalabels: {
                anchor: 'end',
                align: 'start',
                color: '#ffffff'
            }
        }
    };

    const barEixosColors = countEixos.map(x => GlobalState.customColors[x[0]] || getCssVar('--accent'));
    const doughnutEixosColors = countEixos.slice(0, 5).map(x => GlobalState.customColors[x[0]] || getCssVar('--accent'));

    createOrUpdateChart('chart-cover-eixos', 'doughnut', countEixos.slice(0, 5).map(x => x[0]), countEixos.slice(0, 5).map(x => x[1]), 'coverEixos', 'Eixo', {
        customDatasetColors: doughnutEixosColors
    });
    createOrUpdateChart('chart-cover-estados', 'bar', top5States, stackedData, 'coverEstados', 'Estado', barOptions);
    createOrUpdateChart('chart-full-eixos', 'bar', countEixos.map(x => x[0]), countEixos.map(x => x[1]), 'fullEixos', 'Eixo', { 
        ...horizontalBarOptions,
        customDatasetColors: barEixosColors
    });
    createOrUpdateChart('chart-full-unidades', 'bar', countUnidades.slice(0, 10).map(x => x[0]), countUnidades.slice(0, 10).map(x => x[1]), 'fullUnidades', 'Unidade', { 
        ...horizontalBarOptions,
        customDatasetColors: getCssVar('--accent')
    });

    renderMap(countEstados);
    renderWordCloud(data);
    renderTable();
    updateGeoDetailsPanel();
    renderInsights(data);

    // Force resize for ECharts after DOM settles
    setTimeout(() => {
        if (mapChart) mapChart.resize();
        if (wordCloudChart) wordCloudChart.resize();
        if (charts.heatmap) charts.heatmap.resize();
    }, 100);
}

// ==========================================
// INSIGHTS STRATEGICOS
// ==========================================
function renderInsights(data) {
    renderPareto(data);
    renderHeatmap(data);
    updateInsightsHighlights(data);
}

function renderPareto(data) {
    const counts = countBy(data, 'Unidade');
    counts.sort((a, b) => b[1] - a[1]);
    
    const labels = counts.map(x => x[0]);
    const values = counts.map(x => x[1]);

    const dataset = [
        {
            label: 'Volume por Unidade',
            data: values,
            backgroundColor: labels.map(u => u === 'ESMPU' ? '#e74c3c' : getCssVar('--accent')),
            borderRadius: 6
        }
    ];

    const options = {
        scales: {
            y: { 
                beginAtZero: true,
                title: { display: true, text: 'Qtd Iniciativas' }, 
                grid: { color: getCssVar('--border-glass') } 
            }
        },
        plugins: {
            datalabels: {
                anchor: 'end',
                align: 'end',
                color: (context) => {
                    const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';
                    return isDark ? '#ffffff' : '#2c3e50';
                }
            }
        }
    };

    createOrUpdateChart('chart-pareto-orgaos', 'bar', labels, dataset, 'pareto', 'Unidade', options);
}

function renderHeatmap(data) {
    const el = document.getElementById('chart-heatmap-eixo-orgao');
    if (!el) return;
    
    if (!charts.heatmap) {
        charts.heatmap = echarts.init(el);
        charts.heatmap.on('click', (params) => {
            if (params.data && params.data.unidadeName) {
                GlobalState.setFilter('Unidade', params.data.unidadeName);
            }
        });
        window.addEventListener('resize', () => charts.heatmap && charts.heatmap.resize());
    }

    const eixos = [...new Set(rawData.map(d => d['Eixo']))].filter(Boolean);
    // Ordenar unidades por volume total e garantir que a ESMPU esteja presente na Matriz de Calor
    const sortedUnits = countBy(data.length > 0 ? data : rawData, 'Unidade').map(x => x[0]).filter(Boolean);
    let orgaos = sortedUnits.slice(0, 12);
    if (!orgaos.includes('ESMPU') && rawData.some(d => d['Unidade'] === 'ESMPU')) {
        orgaos.pop();
        orgaos.push('ESMPU');
    }

    const heatmapData = [];
    let maxVal = 0;
    orgaos.forEach(org => {
        eixos.forEach(eixo => {
            const val = data.filter(d => d['Unidade'] === org && d['Eixo'] === eixo).length;
            if (val > maxVal) maxVal = val;
        });
    });

    orgaos.forEach((org, orgIdx) => {
        eixos.forEach((eixo, eixoIdx) => {
            const val = data.filter(d => d['Unidade'] === org && d['Eixo'] === eixo).length;
            const eixoColor = GlobalState.customColors[eixo] || getCssVar('--accent');
            // Calcula intensidade baseada no valor (min 15% opacity se val > 0)
            const alpha = val > 0 ? Math.max(0.18, val / (maxVal || 1)) : 0;
            
            heatmapData.push({
                value: [eixoIdx, orgIdx, val || '-'],
                unidadeName: org,
                eixoName: eixo,
                itemStyle: { color: hexToRGBA(eixoColor, alpha) },
                label: {
                    show: GlobalState.showLabels && val > 0,
                    textStyle: {
                        color: getCssVar('--text-main'),
                        fontSize: GlobalState.fontSize,
                        fontWeight: 'bold',
                        textShadowColor: getCssVar('--bg-glass'),
                        textShadowBlur: 2
                    }
                }
            });
        });
    });

    const option = {
        tooltip: {
            position: 'top',
            formatter: (p) => `${p.data.unidadeName} • ${p.data.eixoName}: <strong>${p.data.value[2]}</strong> iniciativa(s)`
        },
        grid: { height: '74%', top: '10%', left: '20%', right: '5%' },
        xAxis: { 
            type: 'category', 
            data: eixos, 
            splitArea: { show: true }, 
            axisLabel: { 
                interval: 0, 
                rotate: 15,
                color: (val) => GlobalState.customColors[val] || getCssVar('--text-main'),
                fontWeight: 'bold'
            } 
        },
        yAxis: {
            type: 'category',
            data: orgaos,
            splitArea: { show: true },
            axisLabel: {
                color: (val) => val === 'ESMPU' ? '#e74c3c' : getCssVar('--text-main'),
                fontWeight: (val) => val === 'ESMPU' ? 'bold' : 'normal'
            }
        },
        visualMap: { show: false }, // Desativado pois usamos cores manuais por Eixo
        series: [{
            name: 'Volume',
            type: 'heatmap',
            data: heatmapData,
            label: { show: true, color: '#2c3e50', fontWeight: 'bold' },
            emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)' } }
        }]
    };

    charts.heatmap.setOption(option);
}

function updateInsightsHighlights(data) {
    const container = document.getElementById('insights-highlights');
    if (!container) return;

    const base = data.length > 0 ? data : rawData;
    const countsUnit = countBy(base, 'Unidade');
    const leaderOrg = countsUnit[0] ? countsUnit[0][0] : '-';
    const leaderVal = countsUnit[0] ? countsUnit[0][1] : 0;

    const countsState = countBy(base, 'Estado');
    const leaderState = countsState[0] ? countsState[0][0] : '-';
    const leaderStateVal = countsState[0] ? countsState[0][1] : 0;

    const esmpuCount = rawData.filter(d => d['Unidade'] === 'ESMPU').length;
    const topEixo = countBy(base, 'Eixo')[0];

    container.innerHTML = `
        <div class="insight-card">
            <div class="icon-box"><i data-lucide="award"></i></div>
            <h4>Unidade Líder no Filtro</h4>
            <p>${leaderOrg}</p>
            <span class="trend">${leaderVal} iniciativas mapeadas</span>
        </div>
        <div class="insight-card">
            <div class="icon-box"><i data-lucide="map"></i></div>
            <h4>UF com Maior Concentração</h4>
            <p>${leaderState}</p>
            <span class="trend">${leaderStateVal} iniciativas no escopo</span>
        </div>
        <div class="insight-card" style="cursor:pointer;" onclick="document.querySelector('[data-target=\\'screen-diagnostico\\']').click()">
            <div class="icon-box" style="background: #e67e22;"><i data-lucide="construction"></i></div>
            <h4>Unidade Piloto (ESMPU)</h4>
            <p>${esmpuCount} Ações Preliminares</p>
            <span class="trend">Em Construção (Aguardando tratativas finais) →</span>
        </div>
        <div class="insight-card">
            <div class="icon-box"><i data-lucide="target"></i></div>
            <h4>Eixo Predominante</h4>
            <p>${topEixo ? topEixo[0] : '-'}</p>
            <span class="trend">${topEixo ? topEixo[1] + ' ocorrências no filtro atual' : '-'}</span>
        </div>
    `;
    lucide.createIcons();
}

// ==========================================
// WORDCLOUD & MAP
// ==========================================
function updateMapColors() {
    if (mapChart) {
        const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';
        mapChart.setOption({
            visualMap: {
                textStyle: { color: getCssVar('--text-main') }
            },
            series: [{
                itemStyle: {
                    borderColor: isDark ? '#0f172a' : '#ffffff',
                    areaColor: isDark ? '#1e293b' : '#ebe7df'
                }
            }]
        });
    }
}

function renderWordCloud(data) {
    if (!wordCloudChart) {
        let el = document.getElementById('chart-wordcloud');
        if (!el) return;
        wordCloudChart = echarts.init(el);
        window.addEventListener('resize', () => wordCloudChart && wordCloudChart.resize());
        // Interação de tabela removida. A nuvem serve apenas a critério informativo visual nesta versão.
    }

    const stopWords = ['de', 'a', 'o', 'que', 'e', 'do', 'da', 'em', 'um', 'para', 'é', 'com', 'não', 'uma', 'os', 'no', 'se', 'na', 'por', 'mais', 'as', 'dos', 'como', 'mas', 'foi', 'ao', 'ele', 'das', 'tem', 'à', 'seu', 'sua', 'ou', 'ser', 'quando', 'muito', 'há', 'nos', 'já', 'está', 'eu', 'também', 'só', 'pelo', 'pela', 'até', 'isso', 'ela', 'entre', 'era', 'depois', 'sem', 'mesmo', 'aos', 'ter', 'seus', 'quem', 'nas', 'me', 'esse', 'eles', 'estão', 'você', 'tinha', 'foram', 'essa', 'num', 'nem', 'suas', 'meu', 'às', 'minha', 'têm', 'numa', 'pelos', 'elas', 'havia', 'seja', 'qual', 'será', 'nós', 'tenho', 'lhe', 'deles', 'essas', 'esses', 'pelas', 'este', 'fosse', 'dele', 'tu', 'te', 'vocês', 'vos', 'lhes', 'meus', 'minhas', 'teu', 'tua', 'teus', 'tuas', 'nosso', 'nossa', 'nossos', 'nossas', 'dela', 'delas', 'esta', 'estes', 'estas', 'aquele', 'aquela', 'aqueles', 'aquelas', 'isto', 'aquilo', 'estou', 'estamos', 'estive', 'esteve', 'estivemos', 'estiveram', 'estava', 'estávamos', 'estavam', 'estivera', 'estivéramos', 'esteja', 'estejamos', 'estejam', 'estivesse', 'estivéssemos', 'estivessem', 'estiver', 'estivermos', 'estiverem', 'hei', 'há', 'havemos', 'hão', 'houve', 'houvemos', 'houveram', 'houvera', 'houvéramos', 'haja', 'hajamos', 'hajam', 'houvesse', 'houvéssemos', 'houvessem', 'houver', 'houvermos', 'houverem', 'houverei', 'houverá', 'houveremos', 'houverão', 'houveria', 'houveríamos', 'houveriam', 'sou', 'somos', 'são', 'era', 'éramos', 'eram', 'fui', 'foi', 'fomos', 'foram', 'fora', 'fôramos', 'seja', 'sejamos', 'sejam', 'fosse', 'fôssemos', 'fossem', 'for', 'formos', 'forem', 'serei', 'será', 'seremos', 'serão', 'seria', 'seríamos', 'seriam', 'tenho', 'tem', 'temos', 'tém', 'tinha', 'tínhamos', 'tinham', 'tive', 'teve', 'tivemos', 'tiveram', 'tivera', 'tivéramos', 'tenha', 'tenhamos', 'tenham', 'tivesse', 'tivéssemos', 'tivessem', 'tiver', 'tivermos', 'tiverem', 'terei', 'terá', 'teremos', 'terão', 'teria', 'teríamos', 'teriam'];
    const wordCounts = {};
    data.forEach(row => {
        const text = (row['Iniciativa BRUTA'] || '') + " " + (row['Iniciativa consolidada'] || '');
        // Substituindo pontuações por espaço para não colar palavras (ex: adequação/substituição)
        text.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, " ").split(/\s+/).forEach(word => {
            if (word.length > 3 && !stopWords.includes(word)) wordCounts[word] = (wordCounts[word] || 0) + 1;
        });
    });

    const topWords = Object.entries(wordCounts).sort((a,b) => b[1]-a[1]).slice(0, 150).map(w => ({ name: w[0], value: w[1] }));
    wordCloudChart.setOption({
        tooltip: { show: true },
        series: [{
            type: 'wordCloud', shape: 'circle', keepAspect: true, width: '100%', height: '100%',
            sizeRange: [10, 60], rotationRange: [-90, 90], gridSize: 4, drawOutOfBound: true,
            textStyle: { 
                fontFamily: getCssVar('--font-heading'), 
                fontWeight: 'bold', 
                color: () => {
                    if (GlobalState.filters['Eixo']) return GlobalState.customColors[GlobalState.filters['Eixo']];
                    const colors = Object.values(GlobalState.customColors);
                    return colors.length ? colors[Math.floor(Math.random() * colors.length)] : getCssVar('--accent');
                }
            },
            data: topWords
        }]
    });
}

function renderMap(countEstados) {
    if (!geoJsonData) return;
    const mapData = countEstados.map(([uf, val]) => ({ name: mapStateNames[uf] || uf, value: val, ufOriginal: uf }));
    const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';

    if (!mapChart) {
        mapChart = echarts.init(document.getElementById('map-brasil'));
        mapChart.on('click', (params) => {
            if (params.data && params.data.ufOriginal) {
                const uf = params.data.ufOriginal;
                GlobalState.setFilter('Estado', uf);
                updateGeoDetails(uf, params.data.name);
            }
        });
        window.addEventListener('resize', () => mapChart && mapChart.resize());
    }

    mapChart.setOption({
        tooltip: {
            trigger: 'item',
            formatter: (params) => {
                if (params.value !== undefined && !isNaN(params.value) && params.value > 0) {
                    return `<strong>${params.name}</strong><br/>Iniciativas mapeadas: <strong>${params.value}</strong>`;
                }
                return `<strong>${params.name}</strong><br/><span style="opacity:0.75;">Sem iniciativas mapeadas</span>`;
            }
        },
        visualMap: {
            type: 'piecewise',
            show: true,
            orient: 'vertical',
            left: 8,
            bottom: 8,
            itemWidth: 14,
            itemHeight: 12,
            itemGap: 6,
            textStyle: { color: getCssVar('--text-main'), fontSize: 11, fontWeight: 600 },
            pieces: [
                { min: 51, label: '51+ iniciativas', color: '#e67e22' },
                { min: 21, max: 50, label: '21 a 50 iniciativas', color: '#0d9488' },
                { min: 11, max: 20, label: '11 a 20 iniciativas', color: '#10b981' },
                { min: 1, max: 10, label: '1 a 10 iniciativas', color: '#38bdf8' }
            ]
        },
        series: [{
            type: 'map',
            map: 'BR',
            roam: true,
            zoom: 1.15,
            itemStyle: {
                borderColor: isDark ? '#0f172a' : '#ffffff',
                borderWidth: 1.2,
                areaColor: isDark ? '#1e293b' : '#ebe7df'
            },
            label: {
                show: true,
                fontSize: 10,
                fontWeight: 'bold',
                color: '#ffffff',
                textBorderColor: 'rgba(15, 23, 42, 0.65)',
                textBorderWidth: 2,
                formatter: (p) => (p.data && p.value > 0) ? `${p.data.ufOriginal}` : ''
            },
            emphasis: {
                itemStyle: {
                    areaColor: '#f59e0b',
                    borderColor: '#ffffff',
                    borderWidth: 1.8
                },
                label: { show: true, color: '#ffffff', fontWeight: 'bold' }
            },
            data: mapData
        }]
    }, true);
}

function updateGeoDetailsPanel() {
    const selectedState = GlobalState.filters['Estado'];
    const container = document.getElementById('geo-details-content');
    if (!container) return;

    if (selectedState) {
        updateGeoDetails(selectedState, mapStateNames[selectedState] || selectedState);
    } else {
        container.innerHTML = `<p class="empty-msg">Clique em um estado no mapa para ver o detalhamento.</p>`;
    }
}

function updateGeoDetails(uf, stateName) {
    const container = document.getElementById('geo-details-content');
    if (!container) return;
    
    const stateData = rawData.filter(d => d['Estado'] === uf);
    if (stateData.length === 0) {
        container.innerHTML = `<p class="empty-msg">Nenhuma iniciativa encontrada para ${stateName}.</p>`;
        return;
    }

    container.innerHTML = `<h4 style="margin-bottom:15px; color:var(--text-main)">${stateName} (${stateData.length} iniciativas)</h4>`;
    
    // Agrupar por eixo para o detalhamento lateral
    const components = {};
    stateData.forEach(d => {
        const eixo = d['Eixo'] || 'Outros';
        if (!components[eixo]) components[eixo] = [];
        components[eixo].push(d['Iniciativa consolidada'] || d['Iniciativa BRUTA']);
    });

    Object.entries(components).forEach(([eixo, items]) => {
        const div = document.createElement('div');
        div.className = 'geo-detail-item';
        const eixoColor = GlobalState.customColors[eixo] || getCssVar('--accent');
        div.innerHTML = `
            <h5 style="color: ${eixoColor}">${eixo}</h5>
            <p>${items.length} ação(ões) capturada(s). Clique para ver na base de dados.</p>
        `;
        div.style.cursor = 'pointer';
        div.onclick = () => {
            GlobalState.setFilter('Eixo', eixo);
            navBtns.forEach(b => { if (b.getAttribute('data-target') === 'screen-data') b.click(); });
        };
        container.appendChild(div);
    });
}



const btnFontMinus = document.getElementById('btn-font-minus');
const btnFontPlus = document.getElementById('btn-font-plus');
const fontSizeVal = document.getElementById('font-size-val');

if (btnFontPlus && btnFontMinus) {
    btnFontPlus.addEventListener('click', () => {
        GlobalState.zoomLevel = Math.min(150, GlobalState.zoomLevel + 5);
        applyGlobalZoom();
    });
    btnFontMinus.addEventListener('click', () => {
        GlobalState.zoomLevel = Math.max(50, GlobalState.zoomLevel - 5);
        applyGlobalZoom();
    });
}

function applyGlobalZoom() {
    fontSizeVal.textContent = GlobalState.zoomLevel + '%';
    // O recurso CSS zoom atende bem à maioria dos casos e aumenta tudo visualmente
    document.body.style.zoom = (GlobalState.zoomLevel / 100).toString();
    
    // Atualiza a fonte base dos labels proporcionalmente para garantir que o DataLabels e o ECharts acompanhem a clareza
    GlobalState.fontSize = Math.round(12 * (GlobalState.zoomLevel / 100));
    updateAllChartsFontSize();
}

function updateAllChartsFontSize() {
    // Atualiza ChartJS
    for (let key in charts) {
        const chart = charts[key];
        if (chart.setOption) continue;
        chart.update(); // O ChartJS vai repuxar dinamicamente pela query do fontSize no datalabels
    }
    // Atualiza ECharts
    if (mapChart) {
        mapChart.setOption({
            series: [{ label: { show: GlobalState.showLabels, textStyle: { fontSize: GlobalState.fontSize } } }]
        });
    }
    if (charts.heatmap) {
        // Usa Merge raso do ECharts para não reconstruir o canvas do zero e evitar call stack loops
        charts.heatmap.setOption({
            series: [{
                label: {
                    show: GlobalState.showLabels,
                    textStyle: { fontSize: GlobalState.fontSize } 
                }
            }]
        });
    }
}



// ==========================================
// TABLE & PAGINATION
// ==========================================
const tableBody = document.querySelector('#data-table tbody');
const tableCount = document.getElementById('table-count');
const pageIndicator = document.getElementById('page-indicator');

function renderTable() {
    const fullData = GlobalState.getTableFilteredData(GlobalState.getFilteredData());
    const totalPages = Math.ceil(fullData.length / GlobalState.pagination.pageSize) || 1;
    
    if (GlobalState.pagination.currentPage > totalPages) GlobalState.pagination.currentPage = totalPages;
    
    const start = (GlobalState.pagination.currentPage - 1) * GlobalState.pagination.pageSize;
    const end = start + GlobalState.pagination.pageSize;
    const dataToRender = fullData.slice(start, end);

    tableBody.innerHTML = '';
    dataToRender.forEach(row => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${row['Eixo'] || '-'}</td><td>${row['Estado'] || '-'}</td><td>${row['Órgão'] || '-'}</td><td>${row['Unidade'] || '-'}</td><td>${row['Iniciativa consolidada'] || '-'}</td>`;
        tableBody.appendChild(tr);
    });

    tableCount.textContent = `Mostrando ${start + 1} - ${Math.min(end, fullData.length)} de ${fullData.length} registros`;
    pageIndicator.textContent = `Página ${GlobalState.pagination.currentPage} de ${totalPages}`;
}

// ==========================================
// INDICADORES LOGIC
// ==========================================
function initIndicadores() {
    const selectEixo = document.getElementById('filter-indicadores-eixo');
    const selectFonte = document.getElementById('filter-indicadores-fonte');
    const selectCat = document.getElementById('filter-indicadores-categoria');

    if (!selectEixo || !selectFonte) return;

    // Contar ocorrências por Eixo, Fonte e Categoria
    const eixoCount = {};
    const fonteCount = {};
    const catCount = {};
    indicadoresData.forEach(d => {
        eixoCount[d.eixo] = (eixoCount[d.eixo] || 0) + 1;
        fonteCount[d.fonte] = (fonteCount[d.fonte] || 0) + 1;
        const c = d.categoria || 'não classificado';
        catCount[c] = (catCount[c] || 0) + 1;
    });

    // Limpar e popular selects com contagem
    selectEixo.innerHTML = '<option value="">Todos os Eixos</option>';
    Object.entries(eixoCount).sort((a, b) => a[0].localeCompare(b[0])).forEach(([e, n]) => {
        selectEixo.add(new Option(`${e} (${n})`, e));
    });

    selectFonte.innerHTML = '<option value="">Todas as Fontes</option>';
    Object.entries(fonteCount).sort((a, b) => a[0].localeCompare(b[0])).forEach(([f, n]) => {
        selectFonte.add(new Option(`${f} (${n})`, f));
    });

    if (selectCat) {
        selectCat.innerHTML = '<option value="">Todas as Categorias</option>';
        Object.entries(catCount).sort((a, b) => a[0].localeCompare(b[0])).forEach(([c, n]) => {
            selectCat.add(new Option(`${c} (${n})`, c));
        });
        selectCat.addEventListener('change', (e) => {
            indicadoresFilters.Categoria = e.target.value;
            indPagination.currentPage = 1;
            renderIndicadores();
        });
    }

    // Event listeners dos filtros
    selectEixo.addEventListener('change', (e) => {
        indicadoresFilters.Eixo = e.target.value;
        indPagination.currentPage = 1;
        renderIndicadores();
    });
    selectFonte.addEventListener('change', (e) => {
        indicadoresFilters.Fonte = e.target.value;
        indPagination.currentPage = 1;
        renderIndicadores();
    });

    // Busca textual
    const searchInput = document.getElementById('search-indicadores');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            indicadoresFilters.Busca = e.target.value.toLowerCase();
            indPagination.currentPage = 1;
            renderIndicadores();
        });
    }

    // Botão limpar
    const btnLimpar = document.getElementById('btn-limpar-indicadores');
    if (btnLimpar) {
        btnLimpar.addEventListener('click', () => {
            indicadoresFilters = { Eixo: '', Fonte: '', Categoria: '', Busca: '' };
            selectEixo.value = '';
            selectFonte.value = '';
            if (selectCat) selectCat.value = '';
            if (searchInput) searchInput.value = '';
            indPagination.currentPage = 1;
            renderIndicadores();
        });
    }

    // Paginação
    const btnPrev = document.getElementById('btn-ind-prev');
    const btnNext = document.getElementById('btn-ind-next');
    if (btnPrev) btnPrev.addEventListener('click', () => {
        if (indPagination.currentPage > 1) { indPagination.currentPage--; renderIndicadores(); }
    });
    if (btnNext) btnNext.addEventListener('click', () => {
        const filtrado = getIndicadoresFiltrados();
        const totalPages = Math.ceil(filtrado.length / indPagination.pageSize) || 1;
        if (indPagination.currentPage < totalPages) { indPagination.currentPage++; renderIndicadores(); }
    });

    // Exportar
    const btnExport = document.getElementById('btn-export-indicadores');
    if (btnExport) {
        btnExport.addEventListener('click', () => exportIndicadoresExcel());
    }

    renderIndicadores();
}

function getIndicadoresFiltrados() {
    return indicadoresData.filter(d => {
        if (indicadoresFilters.Eixo && d.eixo !== indicadoresFilters.Eixo) return false;
        if (indicadoresFilters.Fonte && d.fonte !== indicadoresFilters.Fonte) return false;
        if (indicadoresFilters.Categoria && (d.categoria || 'não classificado') !== indicadoresFilters.Categoria) return false;
        if (indicadoresFilters.Busca) {
            const termo = indicadoresFilters.Busca;
            const match = (
                (d.nome || '').toLowerCase().includes(termo) ||
                (d.eixo || '').toLowerCase().includes(termo) ||
                (d.fonte || '').toLowerCase().includes(termo) ||
                (d.categoria || '').toLowerCase().includes(termo) ||
                (d.requisitos || '').toLowerCase().includes(termo)
            );
            if (!match) return false;
        }
        return true;
    });
}

function renderIndicadores() {
    const filtered = getIndicadoresFiltrados();

    // KPIs
    const kpiTotal = document.getElementById('kpi-total-indicadores');
    if (kpiTotal) kpiTotal.textContent = filtered.length;

    const kpiEixos = document.getElementById('kpi-eixos-indicadores');
    if (kpiEixos) kpiEixos.textContent = [...new Set(filtered.map(d => d.eixo))].length;

    const kpiFontes = document.getElementById('kpi-fontes-indicadores');
    if (kpiFontes) kpiFontes.textContent = [...new Set(filtered.map(d => d.fonte))].length;

    // Gráfico por Eixo
    const eixosCount = {};
    filtered.forEach(d => eixosCount[d.eixo] = (eixosCount[d.eixo] || 0) + 1);
    const sortedEixos = Object.entries(eixosCount).sort((a, b) => b[1] - a[1]);
    const labels = sortedEixos.map(x => x[0]);
    const data = sortedEixos.map(x => x[1]);
    const colors = labels.map(l => GlobalState.customColors[l] || getCssVar('--accent'));

    createOrUpdateChart('chart-indicadores-eixos', 'bar', labels, data, 'indicadoresEixos', 'Eixo', {
        customDatasetColors: colors,
        plugins: { datalabels: { color: '#ffffff', anchor: 'center', align: 'center' } },
        indexAxis: 'y',
        scales: {
            x: { ticks: { color: getCssVar('--text-muted') }, grid: { color: getCssVar('--border-glass') }, beginAtZero: true },
            y: { ticks: { color: getCssVar('--text-muted') } }
        }
    });

    // Contagem
    const countEl = document.getElementById('indicadores-count');
    if (countEl) {
        const total = filtered.length;
        const totalPages = Math.ceil(total / indPagination.pageSize) || 1;
        const start = (indPagination.currentPage - 1) * indPagination.pageSize + 1;
        const end = Math.min(indPagination.currentPage * indPagination.pageSize, total);
        countEl.textContent = total === 0 ? 'Nenhum indicador encontrado' : `Mostrando ${start}–${end} de ${total} indicadores`;
    }

    // Paginação
    const totalPages = Math.ceil(filtered.length / indPagination.pageSize) || 1;
    if (indPagination.currentPage > totalPages) indPagination.currentPage = totalPages;
    const pageIndicator = document.getElementById('ind-page-indicator');
    if (pageIndicator) pageIndicator.textContent = `Página ${indPagination.currentPage} de ${totalPages}`;

    const start = (indPagination.currentPage - 1) * indPagination.pageSize;
    const pageData = filtered.slice(start, start + indPagination.pageSize);

    // Tabela
    const tbody = document.getElementById('indicadores-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (pageData.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6">
                    <div class="indicadores-empty">
                        <i data-lucide="search-x"></i>
                        <p>Nenhum indicador encontrado para os filtros selecionados.</p>
                    </div>
                </td>
            </tr>`;
        lucide.createIcons();
        return;
    }

    pageData.forEach(row => {
        const cor = GlobalState.customColors[row.eixo] || getCssVar('--accent');
        const corHex = colorToHex(cor);
        const reqTruncado = (row.requisitos || '').length > 80
            ? (row.requisitos || '').substring(0, 80) + '…'
            : (row.requisitos || '-');
            
        const inCart = GlobalState.plsWorkflow.actions.some(act => act.indicadores.includes(String(row.id)));
        const actionBtn = inCart 
            ? `<button class="indicador-col-add-btn added" disabled><i data-lucide="check" style="width: 14px;"></i></button>`
            : `<button class="indicador-col-add-btn" onclick="addToPlsCart('${row.id}')"><i data-lucide="plus" style="width: 14px;"></i> Adicionar</button>`;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align:center; font-size: 0.85rem; color: var(--text-muted); font-weight: 700;">${row.id || '-'}</td>
            <td style="font-weight: 600; color: var(--text-main); font-size: 0.9rem;">${row.nome || '-'}</td>
            <td><span class="eixo-badge" style="background-color: ${corHex};" title="${row.eixo}">${row.eixo}</span></td>
            <td style="font-size: 0.85rem; color: var(--text-muted);">${row.categoria || '-'}</td>
            <td class="req-cell" title="${(row.requisitos || '').replace(/"/g, '&quot;')}">${reqTruncado}</td>
            <td style="text-align: center;">${actionBtn}</td>`;
        tbody.appendChild(tr);
    });
    
    lucide.createIcons();
}

function exportIndicadoresExcel() {
    const filtered = getIndicadoresFiltrados();
    if (filtered.length === 0) return alert('Não há indicadores para exportar com os filtros atuais.');

    const exportData = filtered.map(row => ({
        'ID': row.id || '',
        'Nome do Indicador': row.nome || '',
        'Eixo Estratégico': row.eixo || '',
        'Fonte': row.fonte || '',
        'Categoria': row.categoria || '',
        'Requisitos': row.requisitos || ''
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Indicadores');
    XLSX.writeFile(wb, 'BI_Indicadores_Sustentabilidade.xlsx');
}

// ==========================================
// EXPORT LOGIC
// ==========================================
function exportToExcel() {
    const scope = document.querySelector('input[name="export-scope"]:checked').value;
    const data = scope === 'all' ? rawData : GlobalState.getTableFilteredData(GlobalState.getFilteredData());
    
    if (data.length === 0) return alert("Não há dados para exportar com os filtros atuais.");
    
    const exportData = data.map(row => ({
        'Eixo': row['Eixo'] || '',
        'Estado': row['Estado'] || '',
        'Órgão': row['Órgão'] || '',
        'Unidade': row['Unidade'] || '',
        'Iniciativa Consolidada': row['Iniciativa consolidada'] || ''
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Iniciativas");
    XLSX.writeFile(wb, "BI_PLS_Export.xlsx");
}

function exportToPDF() {
    const scope = document.querySelector('input[name="export-scope"]:checked').value;
    const data = scope === 'all' ? rawData : GlobalState.getTableFilteredData(GlobalState.getFilteredData());
    
    if (data.length === 0) return alert("Não há dados para exportar com os filtros atuais.");
    
    // Simplificado: abre a janela de impressão focada na tabela com estilo premium
    const printWindow = window.open('', '_blank');
    const activeText = document.getElementById('modal-active-filters-text').textContent;
    let html = `<html><head><title>Relatório BI PLS</title><style>
        @page { size: landscape; margin: 15mm; }
        body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 0; color: #333; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #2c3e50; padding-bottom: 10px; margin-bottom: 20px; }
        .header h1 { color: #2c3e50; margin: 0; font-size: 24px; }
        .header p { margin: 0; font-size: 12px; color: #666; font-weight: bold; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; page-break-inside: auto; }
        tr { page-break-inside: avoid; page-break-after: auto; }
        th, td { border: 1px solid #e0e0e0; padding: 10px 8px; text-align: left; }
        th { background-color: #2c3e50; color: #ffffff; font-weight: 600; text-transform: uppercase; font-size: 10px; letter-spacing: 0.5px; }
        tbody tr:nth-child(even) { background-color: #f8f9fa; }
        tbody tr:hover { background-color: #f1f5f9; }
    </style></head><body>`;
    html += `<div class="header">`;
    html += `<div><h1>Relatório Consolidado de Iniciativas</h1></div>`;
    html += `<div><p>Gerado em: ${new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: 'long', year: 'numeric'})}</p><p>Total de Registros: ${data.length}</p><p style="color:var(--accent); margin-top:4px;">Filtros: ${scope === 'all' ? 'Nenhum (Base Completa)' : activeText}</p></div>`;
    html += `</div>`;
    html += `<table><thead><tr><th style="width:15%">Eixo</th><th style="width:10%">Estado</th><th style="width:15%">Órgão</th><th style="width:20%">Unidade</th><th style="width:40%">Iniciativa Consolidada</th></tr></thead><tbody>`;
    
    data.forEach(row => {
        html += `<tr><td>${row['Eixo'] || ''}</td><td>${row['Estado'] || ''}</td><td>${row['Órgão'] || ''}</td><td>${row['Unidade'] || ''}</td><td>${row['Iniciativa consolidada'] || ''}</td></tr>`;
    });
    
    html += `</tbody></table></body></html>`;
    
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
}

// ==========================================
// MODAL CONTROL & EVENTS
// ==========================================
const modalExport = document.getElementById('modal-export');
const btnOpenModal = document.getElementById('btn-open-export-modal');
const btnCloseModal = document.getElementById('btn-close-modal');

if (btnOpenModal) btnOpenModal.addEventListener('click', () => {
    modalExport.style.display = 'flex';
    let active = Object.entries(GlobalState.filters).filter(([k,v]) => v !== null).map(([k,v]) => `${k}: ${v}`);
    if (GlobalState.specialFilters.UnidadeGroup) active.push(`Grupo: ${GlobalState.specialFilters.UnidadeGroup}`);
    for (let k in GlobalState.tableFilters) {
        if (GlobalState.tableFilters[k]) active.push(`Tabela [${k}]: ${GlobalState.tableFilters[k]}`);
    }
    const search = document.getElementById('table-search').value;
    if (search) active.push(`Busca: ${search}`);
    
    const filterWrapper = document.getElementById('export-filters-wrapper');
    if (active.length > 0) {
        document.getElementById('modal-active-filters-text').textContent = active.join(' | ');
        if (filterWrapper) filterWrapper.style.display = 'block';
        document.querySelector('input[name="export-scope"][value="filtered"]').checked = true;
    } else {
        if (filterWrapper) filterWrapper.style.display = 'none';
        document.querySelector('input[name="export-scope"][value="all"]').checked = true;
    }
});
if (btnCloseModal) btnCloseModal.addEventListener('click', () => modalExport.style.display = 'none');
window.addEventListener('click', (e) => { if (e.target === modalExport) modalExport.style.display = 'none'; });

document.getElementById('btn-export-xlsx').addEventListener('click', () => { exportToExcel(); modalExport.style.display = 'none'; });
document.getElementById('btn-export-pdf').addEventListener('click', () => { exportToPDF(); modalExport.style.display = 'none'; });

document.getElementById('btn-page-prev').addEventListener('click', () => { if (GlobalState.pagination.currentPage > 1) { GlobalState.pagination.currentPage--; renderTable(); } });
document.getElementById('btn-page-next').addEventListener('click', () => { 
    const fullData = GlobalState.getTableFilteredData(GlobalState.getFilteredData());
    if (GlobalState.pagination.currentPage < Math.ceil(fullData.length / GlobalState.pagination.pageSize)) { GlobalState.pagination.currentPage++; renderTable(); } 
});

document.querySelectorAll('.col-filter').forEach(input => input.addEventListener('input', (e) => GlobalState.setTableFilter(e.target.dataset.col, e.target.value)));
document.getElementById('table-search').addEventListener('input', () => renderTable());

btnClearFilters.addEventListener('click', () => {
    GlobalState.specialFilters.UnidadeGroup = null;
    document.querySelectorAll('.quick-btn').forEach(b => b.classList.remove('active'));
    GlobalState.clearGlobalFilters();
});


document.querySelectorAll('.quick-btn').forEach(btn => btn.addEventListener('click', () => {
    const group = btn.dataset.filterUnit;
    if (GlobalState.specialFilters.UnidadeGroup === group) {
        GlobalState.specialFilters.UnidadeGroup = null;
        btn.classList.remove('active');
    } else {
        document.querySelectorAll('.quick-btn').forEach(b => b.classList.remove('active'));
        GlobalState.specialFilters.UnidadeGroup = group;
        btn.classList.add('active');
    }
    GlobalState.updateUI(); // Adicionado para atualizar sidebar imediatamente
    processAndRender();
}));



themeBtns.forEach(btn => btn.addEventListener('click', () => { htmlEl.setAttribute('data-theme', btn.dataset.themeVal); updateAllChartsColors(); if (mapChart) updateMapColors(); }));
navBtns.forEach(btn => btn.addEventListener('click', () => {
    if (btn.classList.contains('clear-btn')) return;
    navBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    screens.forEach(s => s.classList.remove('active'));
    document.getElementById(btn.dataset.target).classList.add('active');
    
    // Alternação dinâmica da barra lateral de Personalizar vs Resumo do PLS
    const persSidebar = document.getElementById('personalizar-sidebar-content');
    const plsSidebar = document.getElementById('pls-summary-sidebar-content');
    if (persSidebar && plsSidebar) {
        if (btn.dataset.target === 'screen-monte-pls') {
            persSidebar.style.display = 'none';
            plsSidebar.style.display = 'flex';
            renderPlsSidebarSummary(); // Atualiza o resumo lateral do PLS ao entrar na tela
        } else {
            persSidebar.style.display = 'block';
            plsSidebar.style.display = 'none';
        }
    }
    
    // Pequeno delay para garantir que a aba está visível antes de redimensionar
    setTimeout(() => {
        Object.values(charts).forEach(c => c.resize());
        if (mapChart) mapChart.resize();
        if (wordCloudChart) wordCloudChart.resize();
        lucide.createIcons();
    }, 100);
}));

document.getElementById('btn-reset-colors').addEventListener('click', () => {
    GlobalState.customColors = {};
    initLegend();
    updateAllChartsColors();
    processAndRender();
});

// ==========================================
// MONTE SEU PLS LOGIC (Fluxo em Etapas)
// ==========================================

function initMontePls() {
    const sessionUpload = document.getElementById('pls-session-upload');
    const btnLoad = document.getElementById('btn-pls-load');
    const btnSave = document.getElementById('btn-pls-save');
    const btnExportExcel = document.getElementById('btn-pls-export-excel');
    const btnExportPdf = document.getElementById('btn-pls-export-pdf');

    // Controle de Sessão
    if (btnLoad && sessionUpload) {
        btnLoad.addEventListener('click', () => sessionUpload.click());
        sessionUpload.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) loadPlsSession(file);
        });
    }

    if (btnSave) {
        btnSave.addEventListener('click', () => savePlsSession());
    }

    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', () => exportPlsExcel());
    }

    if (btnExportPdf) {
        btnExportPdf.addEventListener('click', () => exportPlsPDF());
    }

    loadPlsFromStorage();
    setPlsStep(GlobalState.plsWorkflow.currentStep || 1); // Inicializa no passo restaurado ou passo 1
}

window.setPlsStep = function(step) {
    if (step < 1 || step > 4) return;
    
    // Validações de avanço de passo
    if (step > 1 && GlobalState.plsWorkflow.selectedEixos.length === 0) {
        alert("Selecione pelo menos 1 Eixo Estratégico antes de avançar.");
        return;
    }
    
    if (step > 2 && GlobalState.plsWorkflow.actions.length === 0) {
        alert("Adicione pelo menos 1 Ação de Sustentabilidade antes de avançar para a vinculação de indicadores ou validação.");
        return;
    }
    
    GlobalState.plsWorkflow.currentStep = step;
    savePlsToStorage();
    
    // Atualiza progresso visual das etapas (1 a 4)
    for (let i = 1; i <= 4; i++) {
        const container = document.getElementById(`pls-step-${i}-container`);
        const indicator = document.getElementById(`pls-step-indicator-${i}`);
        const line = document.getElementById(`pls-step-line-${i}`);
        
        if (container) {
            container.style.display = i === step ? 'block' : 'none';
        }
        
        if (indicator) {
            if (i === step) {
                indicator.className = 'pls-step-item active';
            } else if (i < step) {
                indicator.className = 'pls-step-item completed';
            } else {
                indicator.className = 'pls-step-item';
            }
        }
        
        if (line) {
            if (i < step) {
                line.className = 'pls-step-line active';
            } else {
                line.className = 'pls-step-line';
            }
        }
    }
    
    renderPlsWorkflow();
    renderPlsSidebarSummary();
};

window.renderPlsWorkflow = function() {
    const step = GlobalState.plsWorkflow.currentStep;
    if (step === 1) {
        renderPlsStep1();
    } else if (step === 2) {
        renderPlsStep2();
    } else if (step === 3) {
        renderPlsStep3();
    } else if (step === 4) {
        renderPlsStep4();
    }
};

// Passo 1: Escolha dos Eixos
function renderPlsStep1() {
    const grid = document.getElementById('pls-step1-eixos-grid');
    if (!grid) return;
    
    // Eixos disponíveis na base
    const eixos = [...new Set(indicadoresData.map(d => d.eixo))].filter(Boolean).sort();
    grid.innerHTML = '';
    
    eixos.forEach(eixo => {
        const isSelected = GlobalState.plsWorkflow.selectedEixos.includes(eixo);
        const color = GlobalState.customColors[eixo] || getCssVar('--accent');
        const colorHex = colorToHex(color);
        
        const iconsMap = {
            'Energia Elétrica': 'zap',
            'Resíduos': 'trash-2',
            'Água': 'droplet'
        };
        const iconName = iconsMap[eixo] || 'check-square';
        
        const card = document.createElement('div');
        card.className = `pls-eixo-card ${isSelected ? 'selected' : ''}`;
        card.innerHTML = `
            <div class="pls-eixo-icon" style="background-color: ${colorHex};">
                <i data-lucide="${iconName}" style="width: 24px; height: 24px;"></i>
            </div>
            <h4>${eixo}</h4>
            <p style="font-size: 0.8rem; color: var(--text-muted); margin: 0;">Clique para escolher</p>
        `;
        
        card.addEventListener('click', () => {
            togglePlsEixo(eixo);
        });
        
        grid.appendChild(card);
    });
    
    lucide.createIcons();
}

window.togglePlsEixo = function(eixo) {
    const index = GlobalState.plsWorkflow.selectedEixos.indexOf(eixo);
    if (index > -1) {
        GlobalState.plsWorkflow.selectedEixos.splice(index, 1);
        // Remove ações vinculadas a esse eixo para manter a integridade
        GlobalState.plsWorkflow.actions = GlobalState.plsWorkflow.actions.filter(a => a.eixo !== eixo);
    } else {
        GlobalState.plsWorkflow.selectedEixos.push(eixo);
    }
    renderPlsStep1();
    savePlsToStorage();
    renderPlsSidebarSummary();
};

// Passo 2: Definição de Ações / Formas de Trabalho (Com Taxonomia)
window.handlePlsTaxonomyChange = function(eixo, selectEl) {
    const idSuffix = eixo.replace(/\s+/g, '');
    const customContainer = document.getElementById(`pls-action-custom-container-${idSuffix}`);
    if (customContainer) {
        customContainer.style.display = selectEl.value === '__custom__' ? 'block' : 'none';
    }
};

function normalizeTaxonomyText(text) {
    if (!text) return '';
    return text.toString()
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function renderPlsStep2() {
    const container = document.getElementById('pls-step2-eixos-actions-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (GlobalState.plsWorkflow.selectedEixos.length === 0) {
        container.innerHTML = `
            <div class="pls-empty-cart">
                <i data-lucide="alert-circle"></i>
                <p>Nenhum eixo selecionado. Por favor, volte e escolha pelo menos 1 eixo estratégico.</p>
            </div>`;
        lucide.createIcons();
        return;
    }
    
    GlobalState.plsWorkflow.selectedEixos.forEach(eixo => {
        const color = GlobalState.customColors[eixo] || getCssVar('--accent');
        const colorHex = colorToHex(color);
        const idSuffix = eixo.replace(/\s+/g, '');
        
        const card = document.createElement('div');
        card.className = 'pls-action-group-card';
        
        // Filtra ações criadas neste eixo
        const axisActions = GlobalState.plsWorkflow.actions.filter(a => a.eixo === eixo);
        
        // Extrai iniciativas taxonômicas do Excel rawData para este Eixo consolidando duplicidades
        const seenNormal = new Set();
        const taxonomyActions = [];
        
        rawData.forEach(d => {
            const rowEixo = d['Eixo'] ? d['Eixo'].toString().trim().toLowerCase() : '';
            const targetEixo = eixo.toString().trim().toLowerCase();
            
            if (rowEixo === targetEixo) {
                const rawText = d['Iniciativa consolidada'];
                if (rawText) {
                    const cleanText = rawText.toString().trim();
                    const normText = normalizeTaxonomyText(cleanText);
                    
                    if (normText && !seenNormal.has(normText)) {
                        seenNormal.add(normText);
                        taxonomyActions.push(cleanText);
                    }
                }
            }
        });
        
        taxonomyActions.sort((a, b) => a.localeCompare(b, 'pt-BR'));
        
        let selectOptionsHTML = '<option value="">-- Selecione uma Iniciativa Padronizada --</option>';
        taxonomyActions.forEach(act => {
            selectOptionsHTML += `<option value="${act.replace(/"/g, '&quot;')}">${act}</option>`;
        });
        selectOptionsHTML += `<option value="__custom__">[Outra Ação / Personalizada...]</option>`;
        
        let actionsListHTML = '';
        if (axisActions.length === 0) {
            actionsListHTML = `
                <p style="font-size: 0.9rem; color: var(--text-muted); font-style: italic; text-align: center; padding: 15px 0;">
                    Nenhuma ação corporativa adicionada para este eixo ainda.
                </p>`;
        } else {
            axisActions.forEach((act, idx) => {
                const badgeOrigem = act.origem ? `<span style="background: rgba(26,188,156,0.15); color: #16a085; padding: 2px 8px; border-radius: 12px; font-size: 0.72rem; font-weight: 700; margin-left: 8px;">${act.origem}</span>` : '';
                actionsListHTML += `
                    <div class="pls-action-item-card">
                        <div class="pls-action-item-header">
                            <div>
                                <strong style="color: var(--text-main); font-size: 0.95rem;">${idx + 1}. Ação Consolidada: ${act.nome}</strong>
                                ${badgeOrigem}
                            </div>
                            <button class="pls-btn-remove" onclick="removePlsAction('${act.id}')" title="Excluir ação">
                                <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
                            </button>
                        </div>
                        <p style="font-size: 0.88rem; color: var(--text-muted); white-space: pre-wrap; margin: 0; font-style: italic;"><strong>Forma de Trabalho (Ação Bruta / Operacional):</strong> ${act.descricao}</p>
                        <div style="display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; padding-top: 8px; border-top: 1px dashed var(--border-glass); font-size: 0.78rem; color: var(--text-muted);">
                            <span><strong>Área Responsável:</strong> ${act.areaResponsavel || 'Comissão de Sustentabilidade'}</span>
                            <span>•</span>
                            <span><strong>Periodicidade:</strong> ${act.periodicidade || 'Mensal'}</span>
                            <span>•</span>
                            <span><strong>Base de Cálculo:</strong> ${act.baseCalculo || 'Total Absoluto'}</span>
                            <span>•</span>
                            <span><strong>Linha de Base (2023–2025):</strong> ${act.linhaBase || 'A levantar'}</span>
                            <span>•</span>
                            <span><strong>Meta (2026–2028):</strong> ${act.meta || 'A definir'}</span>
                        </div>
                    </div>`;
            });
        }
        
        card.innerHTML = `
            <div class="pls-action-group-header">
                <span class="eixo-badge" style="background-color: ${colorHex}; font-size: 0.85rem; padding: 4px 12px;">${eixo}</span>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px; padding: 16px; background: rgba(0,0,0,0.01); border-radius: 12px; border: 1px dashed var(--border-glass);">
                <strong style="font-size: 0.85rem; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px;">Adicionar Ação Corporativa (Alinhada aos 6 Desafios de Governança):</strong>
                
                <!-- Dropdown de Taxonomia -->
                <select id="pls-action-select-${idSuffix}" class="glass-input" style="width: 100%; font-size: 0.88rem;" onchange="handlePlsTaxonomyChange('${eixo}', this)">
                    ${selectOptionsHTML}
                </select>
                
                <!-- Input de texto livre (oculto por padrão, exibe se __custom__ for selecionado) -->
                <div id="pls-action-custom-container-${idSuffix}" style="display: none;">
                    <input type="text" id="pls-action-custom-input-${idSuffix}" placeholder="Digite o nome da ação personalizada..." class="glass-input" style="width: 100%; font-size: 0.88rem; margin-top: 4px;">
                </div>
                
                <textarea id="pls-action-desc-input-${idSuffix}" placeholder="Descreva aqui a Forma de Trabalho operacional (Ação Bruta), detalhando como a iniciativa será executada na unidade..." class="pls-action-textarea" style="min-height: 68px;"></textarea>

                <!-- Campos de Governança (Relatório 12: Articulação de Áreas, Linha de Base, Base de Cálculo e Metas) -->
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px;">
                    <div>
                        <label class="pls-action-label" style="font-size: 0.72rem; margin-bottom: 3px;">Área Responsável (Desafio 1.4)</label>
                        <select id="pls-action-area-${idSuffix}" class="glass-input" style="width: 100%; font-size: 0.82rem; padding: 8px 10px;">
                            <option value="Comissão de Sustentabilidade">Comissão de Sustentabilidade</option>
                            <option value="Engenharia e Manutenção">Engenharia e Manutenção</option>
                            <option value="Compras e Licitações">Compras e Licitações</option>
                            <option value="Contratos e Serviços Gerais">Contratos e Serviços Gerais</option>
                            <option value="Comunicação Social">Comunicação Social</option>
                            <option value="Gestão de Pessoas">Gestão de Pessoas</option>
                            <option value="Tecnologia da Informação (TI)">Tecnologia da Informação (TI)</option>
                        </select>
                    </div>
                    <div>
                        <label class="pls-action-label" style="font-size: 0.72rem; margin-bottom: 3px;">Periodicidade (Desafio 1.5)</label>
                        <select id="pls-action-period-${idSuffix}" class="glass-input" style="width: 100%; font-size: 0.82rem; padding: 8px 10px;">
                            <option value="Mensal">Mensal</option>
                            <option value="Trimestral">Trimestral</option>
                            <option value="Semestral">Semestral</option>
                            <option value="Anual">Anual</option>
                            <option value="Contínua">Contínua</option>
                        </select>
                    </div>
                    <div>
                        <label class="pls-action-label" style="font-size: 0.72rem; margin-bottom: 3px;">Base de Cálculo (Desafio 1.2)</label>
                        <select id="pls-action-basecalc-${idSuffix}" class="glass-input" style="width: 100%; font-size: 0.82rem; padding: 8px 10px;">
                            <option value="Total Absoluto">Total Absoluto</option>
                            <option value="Per Capita (Pop. Fixa + Flutuante)">Per Capita (Pop. Fixa + Flutuante)</option>
                            <option value="Por Área Construída (m²)">Por Área Construída (m²)</option>
                            <option value="Gravimétrico Contínuo (kg)">Gravimétrico Contínuo (kg)</option>
                            <option value="Indicador de Processo / Entrega">Indicador de Processo / Entrega</option>
                        </select>
                    </div>
                    <div>
                        <label class="pls-action-label" style="font-size: 0.72rem; margin-bottom: 3px;">Linha de Base 2023–2025 (Desafio 1.1)</label>
                        <input type="text" id="pls-action-baseline-${idSuffix}" placeholder="Ex: Média 2023-2025 ou Marco Zero" class="glass-input" style="width: 100%; font-size: 0.82rem; padding: 8px 10px;">
                    </div>
                    <div>
                        <label class="pls-action-label" style="font-size: 0.72rem; margin-bottom: 3px;">Meta 2026–2028 (Desafio 1.2)</label>
                        <input type="text" id="pls-action-meta-${idSuffix}" placeholder="Ex: Reduzir 10% até 2028 / 100% executado" class="glass-input" style="width: 100%; font-size: 0.82rem; padding: 8px 10px;">
                    </div>
                </div>

                <div style="display: flex; justify-content: flex-end;">
                    <button class="pls-btn-add" onclick="addPlsAction('${eixo}')" style="padding: 8px 16px;"><i data-lucide="plus"></i> Incluir Ação no Plano</button>
                </div>
            </div>
            
            <div class="pls-actions-list-wrapper">
                <strong style="font-size: 0.82rem; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px; display: block; margin-bottom: 8px;">Ações Cadastradas (${axisActions.length}):</strong>
                ${actionsListHTML}
            </div>
        `;
        
        container.appendChild(card);
    });
    
    lucide.createIcons();
}

window.addPlsAction = function(eixo) {
    const idSuffix = eixo.replace(/\s+/g, '');
    const selectEl = document.getElementById(`pls-action-select-${idSuffix}`);
    const customInput = document.getElementById(`pls-action-custom-input-${idSuffix}`);
    const descInput = document.getElementById(`pls-action-desc-input-${idSuffix}`);
    const areaInput = document.getElementById(`pls-action-area-${idSuffix}`);
    const periodInput = document.getElementById(`pls-action-period-${idSuffix}`);
    const baseCalcInput = document.getElementById(`pls-action-basecalc-${idSuffix}`);
    const baselineInput = document.getElementById(`pls-action-baseline-${idSuffix}`);
    const metaInput = document.getElementById(`pls-action-meta-${idSuffix}`);
    
    if (!selectEl || !descInput) return;
    
    let nome = selectEl.value;
    
    if (nome === '__custom__') {
        if (customInput) {
            nome = customInput.value.trim();
        } else {
            nome = '';
        }
    }
    
    const descricao = descInput.value.trim();
    
    if (!nome) {
        alert("Selecione uma iniciativa padronizada ou digite o nome de uma ação personalizada.");
        return;
    }
    
    if (!descricao) {
        alert("Descreva a forma de trabalho operacional local antes de incluir.");
        return;
    }
    
    const newAction = {
        id: 'action_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        eixo: eixo,
        nome: nome,
        descricao: descricao,
        areaResponsavel: areaInput ? areaInput.value : 'Comissão de Sustentabilidade',
        periodicidade: periodInput ? periodInput.value : 'Mensal',
        baseCalculo: baseCalcInput ? baseCalcInput.value : 'Total Absoluto',
        linhaBase: (baselineInput && baselineInput.value.trim()) ? baselineInput.value.trim() : 'Levantamento 2023–2025',
        meta: (metaInput && metaInput.value.trim()) ? metaInput.value.trim() : 'Consolidar até 2028',
        origem: 'Personalizada',
        indicadores: [] // Sem indicadores vinculados ainda
    };
    
    GlobalState.plsWorkflow.actions.push(newAction);
    
    // Limpar campos
    selectEl.value = '';
    if (customInput) customInput.value = '';
    descInput.value = '';
    if (baselineInput) baselineInput.value = '';
    if (metaInput) metaInput.value = '';
    
    const customContainer = document.getElementById(`pls-action-custom-container-${idSuffix}`);
    if (customContainer) customContainer.style.display = 'none';
    
    renderPlsStep2();
    savePlsToStorage();
    renderPlsSidebarSummary();
};

window.removePlsAction = function(actionId) {
    GlobalState.plsWorkflow.actions = GlobalState.plsWorkflow.actions.filter(a => a.id !== actionId);
    renderPlsStep2();
    savePlsToStorage();
    renderPlsSidebarSummary();
};

// Passo 3: Vinculação de Indicadores
function renderPlsStep3() {
    const container = document.getElementById('pls-step3-actions-linkage-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (GlobalState.plsWorkflow.actions.length === 0) {
        container.innerHTML = `
            <div class="pls-empty-cart">
                <i data-lucide="alert-triangle"></i>
                <p>Nenhuma ação corporativa foi criada na Etapa 2. Por favor, volte e adicione ações aos eixos selecionados.</p>
            </div>`;
        lucide.createIcons();
        return;
    }
    
    GlobalState.plsWorkflow.actions.forEach(action => {
        const color = GlobalState.customColors[action.eixo] || getCssVar('--accent');
        const colorHex = colorToHex(color);
        
        const card = document.createElement('div');
        card.className = 'pls-action-linkage-card';
        
        // Filtra indicadores pertencentes ao Eixo correspondente a esta ação
        const validIndicators = indicadoresData.filter(ind => ind.eixo === action.eixo);
        
        let linkageHTML = '';
        if (validIndicators.length === 0) {
            linkageHTML = `<p style="font-size: 0.85rem; color: var(--text-muted); font-style: italic;">Nenhum indicador disponível para o eixo ${action.eixo}.</p>`;
        } else {
            linkageHTML = `<div class="pls-linkage-grid">`;
            validIndicators.forEach(ind => {
                const isLinked = action.indicadores.includes(String(ind.id));
                linkageHTML += `
                    <div class="pls-linkage-card ${isLinked ? 'linked' : ''}" onclick="toggleIndicatorLinkage('${action.id}', '${ind.id}')">
                        <input type="checkbox" class="pls-linkage-checkbox" ${isLinked ? 'checked' : ''} onclick="event.stopPropagation(); toggleIndicatorLinkage('${action.id}', '${ind.id}')">
                        <div style="display:flex; flex-direction:column; gap:2px;">
                            <span style="font-size:0.88rem; font-weight:600; color:var(--text-main);">${ind.nome}</span>
                            <span style="font-size:0.75rem; color:var(--text-muted);">${ind.categoria || 'Métrica'} | ID: ${ind.id}</span>
                        </div>
                    </div>`;
            });
            linkageHTML += `</div>`;
        }
        
        card.innerHTML = `
            <div class="pls-action-linkage-header">
                <div style="display: flex; flex-direction: column; gap: 4px;">
                    <strong style="font-size: 1.05rem; color: var(--text-main);">${action.nome}</strong>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span class="eixo-badge" style="background-color: ${colorHex}; font-size: 0.72rem;">${action.eixo}</span>
                        <span style="font-size: 0.75rem; color: var(--text-muted);">${action.indicadores.length} indicador(es) vinculado(s)</span>
                    </div>
                </div>
            </div>
            
            <p style="font-size:0.85rem; color: var(--text-muted); white-space: pre-wrap; padding: 10px; background: rgba(0,0,0,0.01); border-left: 3px solid ${colorHex}; border-radius: 4px; margin-bottom: 16px; font-style: italic;"><strong>Forma de Trabalho:</strong> ${action.descricao}</p>
            
            <div class="linkage-selector-wrapper">
                <strong style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px; display: block; margin-bottom: 8px;">
                    Vincular Indicadores para auditar a eficácia desta ação:
                </strong>
                ${linkageHTML}
            </div>
        `;
        
        container.appendChild(card);
    });
    
    lucide.createIcons();
}

window.toggleIndicatorLinkage = function(actionId, indicatorId) {
    const action = GlobalState.plsWorkflow.actions.find(a => a.id === actionId);
    if (!action) return;
    
    const indStr = String(indicatorId);
    const index = action.indicadores.indexOf(indStr);
    if (index > -1) {
        action.indicadores.splice(index, 1);
    } else {
        action.indicadores.push(indStr);
    }
    
    renderPlsStep3();
    savePlsToStorage();
    renderPlsSidebarSummary();
    renderIndicadores(); // Sincroniza estado visual das tabelas
};

// ==========================================
// V05: AUDITORIA DE PRONTIDÃO (6 DESAFIOS) E GOVERNANÇA POR ÁREA (ETAPA 4)
// ==========================================
const STORAGE_KEYS = {
    pls: 'esmpu_pls_workflow_v5',
    checklist: 'esmpu_checklist_v5',
    monitoring: 'esmpu_monitoring_v5'
};

function savePlsToStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.pls, JSON.stringify(GlobalState.plsWorkflow));
    } catch (e) { /* Ignore quota/privacy mode */ }
}

function loadPlsFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.pls);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.selectedEixos) && Array.isArray(parsed.actions)) {
            GlobalState.plsWorkflow = {
                currentStep: parsed.currentStep || 1,
                selectedEixos: parsed.selectedEixos,
                actions: parsed.actions,
                focalPoints: parsed.focalPoints || {}
            };
        }
    } catch (e) { /* Ignore */ }
}

function saveChecklistToStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(desafiosChecklistState));
    } catch (e) { /* Ignore */ }
}

function loadChecklistFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.checklist);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === DESAFIOS_CHECKLIST_ITEMS.length) {
            desafiosChecklistState = parsed;
        }
    } catch (e) { /* Ignore */ }
}

function saveMonitoringToStorage() {
    try {
        localStorage.setItem(STORAGE_KEYS.monitoring, JSON.stringify(monitoringRecords));
    } catch (e) { /* Ignore */ }
}

function loadMonitoringFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.monitoring);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
            monitoringRecords = parsed;
            return true;
        }
    } catch (e) { /* Ignore */ }
    return false;
}

function evaluatePlsReadiness() {
    const actions = GlobalState.plsWorkflow.actions || [];
    const eixos = GlobalState.plsWorkflow.selectedEixos || [];
    const total = actions.length;

    const standardNames = new Set(DIAG_GAP_DATA.map(d => normalizeTaxonomyText(d.acao)));
    const coveredCats = new Set();
    actions.forEach(a => {
        const norm = normalizeTaxonomyText(a.nome);
        if (standardNames.has(norm)) coveredCats.add(norm);
    });

    const withBaseline = actions.filter(a => a.linhaBase && a.linhaBase.trim() && a.linhaBase.trim().toLowerCase() !== 'a levantar').length;
    const withMetaAndBase = actions.filter(a => a.meta && a.meta.trim() && a.meta.trim().toLowerCase() !== 'a definir' && a.baseCalculo).length;

    const gravimetricIds = new Set(['44', '45', '46', '47', '48']);
    const hasResiduosAxis = eixos.includes('Resíduos') || actions.some(a => a.eixo === 'Resíduos');
    const hasGravimetricLinked = actions.some(a => a.eixo === 'Resíduos' && (a.indicadores || []).some(id => {
        if (gravimetricIds.has(String(id))) return true;
        const found = indicadoresData.find(ind => String(ind.id) === String(id));
        return found && String(found.categoria || '').toLowerCase().includes('gravim');
    }));

    const areasSet = new Set(actions.map(a => a.areaResponsavel || 'Comissão de Sustentabilidade'));
    const withArea = actions.filter(a => a.areaResponsavel && a.areaResponsavel.trim()).length;
    const withPeriodAndInd = actions.filter(a => a.periodicidade && (a.indicadores || []).length > 0).length;

    const checks = [
        {
            ref: 'Desafio 1.1',
            titulo: 'Diagnóstico e Linha de Base (2023–2025)',
            status: total > 0 && withBaseline === total ? 'ok' : (withBaseline > 0 ? 'warn' : 'fail'),
            detalhe: total === 0
                ? 'Nenhuma ação cadastrada para avaliar a Linha de Base.'
                : `${withBaseline} de ${total} ação(ões) possuem Linha de Base registrada.`,
            acaoTexto: 'Revisar na Etapa 2',
            acaoKey: 'step2'
        },
        {
            ref: 'Desafio 1.2',
            titulo: 'Bases de Cálculo, Metas e Gravimetria (kg)',
            status: total === 0 ? 'fail' : (withMetaAndBase === total && (!hasResiduosAxis || hasGravimetricLinked) ? 'ok' : 'warn'),
            detalhe: total === 0
                ? 'Cadastre ações e vincule indicadores para auditar metas e gravimetria.'
                : `${withMetaAndBase}/${total} ações com meta e base de cálculo. ${hasResiduosAxis ? (hasGravimetricLinked ? 'Indicador gravimétrico (kg) ativo em Resíduos.' : 'Alerta: eixo Resíduos ainda sem indicador gravimétrico (IDs 44–48).') : 'Eixo Resíduos fora do escopo.'}`,
            acaoTexto: 'Vincular Indicadores (Etapa 3)',
            acaoKey: 'step3'
        },
        {
            ref: 'Desafio 1.3',
            titulo: 'Padronização Taxonômica (Camada Dupla)',
            status: coveredCats.size >= 12 ? 'ok' : (coveredCats.size >= 6 ? 'warn' : 'fail'),
            detalhe: `${coveredCats.size} de 17 categorias consolidadas cobertas (${Math.round((coveredCats.size / 17) * 100)}%). Camada dupla preserva a forma de trabalho local.`,
            acaoTexto: 'Consultar Lacunas / Taxonomia',
            acaoKey: 'diagnostico'
        },
        {
            ref: 'Desafio 1.4',
            titulo: 'Articulação e Corresponsabilidade entre Áreas',
            status: total > 0 && withArea === total && areasSet.size >= 3 ? 'ok' : (withArea > 0 ? 'warn' : 'fail'),
            detalhe: total === 0
                ? 'Nenhuma área executora vinculada ainda.'
                : `${withArea}/${total} ações atribuídas, distribuídas em ${areasSet.size} área(s) executora(s).`,
            acaoTexto: 'Definir Pontos Focais abaixo',
            acaoKey: 'governanca'
        },
        {
            ref: 'Desafio 1.5',
            titulo: 'Rotina de Monitoramento & Indicadores Auditáveis',
            status: total > 0 && withPeriodAndInd === total ? 'ok' : (withPeriodAndInd > 0 ? 'warn' : 'fail'),
            detalhe: total === 0
                ? 'Adicione ações e vincule métricas para consolidar a rotina de coleta.'
                : `${withPeriodAndInd} de ${total} ação(ões) possuem periodicidade e ao menos 1 indicador vinculado.`,
            acaoTexto: 'Abrir Monitoramento',
            acaoKey: 'coleta'
        },
        {
            ref: 'Desafio 1.6',
            titulo: 'Solução Aberta e Prontidão para Transferência',
            status: total > 0 ? 'ok' : 'warn',
            detalhe: 'Autosave local ativo no navegador + exportação aberta em JSON, Excel (2 abas) e PDF institucional (com fichas por área).',
            acaoTexto: 'Ver Guia & Transferência',
            acaoKey: 'guia'
        }
    ];

    let points = 0;
    checks.forEach(c => {
        if (c.status === 'ok') points += 1;
        else if (c.status === 'warn') points += 0.5;
    });
    const score = total === 0 ? 0 : Math.round((points / checks.length) * 100);

    return { score, checks, coveredCount: coveredCats.size, areasCount: areasSet.size };
}

function getGovernanceSummaryByArea() {
    const map = {};
    (GlobalState.plsWorkflow.actions || []).forEach(act => {
        const area = act.areaResponsavel || 'Comissão de Sustentabilidade';
        if (!map[area]) {
            map[area] = {
                area,
                focalPoint: (GlobalState.plsWorkflow.focalPoints && GlobalState.plsWorkflow.focalPoints[area]) || '',
                actions: [],
                periodicidades: new Set(),
                indicadoresSet: new Set()
            };
        }
        map[area].actions.push(act);
        if (act.periodicidade) map[area].periodicidades.add(act.periodicidade);
        (act.indicadores || []).forEach(id => map[area].indicadoresSet.add(String(id)));
    });
    return Object.values(map).sort((a, b) => b.actions.length - a.actions.length);
}

window.updateAreaFocalPoint = function(area, value) {
    if (!GlobalState.plsWorkflow.focalPoints) GlobalState.plsWorkflow.focalPoints = {};
    GlobalState.plsWorkflow.focalPoints[area] = value.trim();
    savePlsToStorage();
};

window.runReadinessAction = function(key) {
    if (key === 'step2') setPlsStep(2);
    else if (key === 'step3') setPlsStep(3);
    else if (key === 'diagnostico') document.querySelector('[data-target="screen-diagnostico"]')?.click();
    else if (key === 'governanca') document.getElementById('pls-governance-matrix-container')?.scrollIntoView({ behavior: 'smooth' });
    else if (key === 'coleta') document.querySelector('[data-target="screen-coleta"]')?.click();
    else if (key === 'guia') openPresentationModal('guia');
};

function renderPlsStep4() {
    const auditGrid = document.getElementById('pls-readiness-audit-grid');
    const scoreBadge = document.getElementById('pls-readiness-score-badge');
    const govContainer = document.getElementById('pls-governance-matrix-container');
    if (!auditGrid || !govContainer) return;

    const readiness = evaluatePlsReadiness();
    if (scoreBadge) {
        const label = readiness.score >= 85 ? 'Pronto para Aprovação' : (readiness.score >= 55 ? 'Ajustes Recomendados' : 'Em Elaboração');
        const bg = readiness.score >= 85 ? 'rgba(22, 160, 133, 0.15)' : (readiness.score >= 55 ? 'rgba(230, 126, 34, 0.15)' : 'rgba(231, 76, 60, 0.15)');
        const fg = readiness.score >= 85 ? '#16a085' : (readiness.score >= 55 ? '#d35400' : '#c0392b');
        scoreBadge.style.background = bg;
        scoreBadge.style.color = fg;
        scoreBadge.textContent = `Prontidão: ${readiness.score}% • ${label}`;
    }

    auditGrid.innerHTML = readiness.checks.map(c => {
        const icon = c.status === 'ok' ? 'check-circle-2' : (c.status === 'warn' ? 'alert-triangle' : 'x-circle');
        const iconColor = c.status === 'ok' ? '#16a085' : (c.status === 'warn' ? '#e67e22' : '#e74c3c');
        const badgeTxt = c.status === 'ok' ? 'Atendido' : (c.status === 'warn' ? 'Atenção' : 'Pendente');
        return `
            <div class="readiness-audit-card status-${c.status}">
                <div>
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px;">
                        <span style="font-size: 0.75rem; font-weight: 800; text-transform: uppercase; color: ${iconColor}; display: inline-flex; align-items: center; gap: 5px;">
                            <i data-lucide="${icon}" style="width: 15px; height: 15px;"></i> ${c.ref}
                        </span>
                        <span style="font-size: 0.72rem; font-weight: 700; color: ${iconColor}; background: rgba(0,0,0,0.04); padding: 2px 8px; border-radius: 10px;">${badgeTxt}</span>
                    </div>
                    <strong style="display: block; font-size: 0.9rem; color: var(--text-main); margin-bottom: 5px;">${c.titulo}</strong>
                    <p style="font-size: 0.8rem; color: var(--text-muted); margin: 0; line-height: 1.45;">${c.detalhe}</p>
                </div>
                <div style="margin-top: 6px;">
                    <button class="btn-pls-session" style="font-size: 0.74rem; padding: 4px 10px;" onclick="runReadinessAction('${c.acaoKey}')">
                        ${c.acaoTexto}
                    </button>
                </div>
            </div>
        `;
    }).join('');

    const areas = getGovernanceSummaryByArea();
    if (areas.length === 0) {
        govContainer.innerHTML = `<p style="font-style: italic; color: var(--text-muted); padding: 14px;">Adicione ações na Etapa 2 para gerar automaticamente a Matriz de Corresponsabilidade por Área.</p>`;
    } else {
        govContainer.innerHTML = `
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        <th style="text-align: left;">Área Responsável</th>
                        <th style="text-align: left; width: 240px;">Ponto Focal / Agente Setorial</th>
                        <th style="text-align: center; width: 90px;">Ações</th>
                        <th style="text-align: center; width: 100px;">Indicadores</th>
                        <th style="text-align: left;">Periodicidades</th>
                        <th style="text-align: center; width: 150px;">Ficha de Coleta</th>
                    </tr>
                </thead>
                <tbody>
                    ${areas.map(item => {
                        const safeAreaAttr = item.area.replace(/'/g, "\\'").replace(/"/g, '&quot;');
                        const safeFocal = (item.focalPoint || '').replace(/"/g, '&quot;');
                        const periodBadges = [...item.periodicidades].map(p => `<span style="display:inline-block; background: rgba(52, 152, 219, 0.14); color: #2980b9; padding: 2px 7px; border-radius: 8px; font-size: 0.72rem; font-weight: 700; margin: 2px;">${p}</span>`).join('');
                        return `
                            <tr>
                                <td style="font-weight: 700; color: var(--text-main); font-size: 0.86rem;">${item.area}</td>
                                <td>
                                    <input type="text" class="glass-input" style="width: 100%; padding: 6px 9px; font-size: 0.8rem;" placeholder="Nome / E-mail do Ponto Focal..." value="${safeFocal}" onchange="updateAreaFocalPoint('${safeAreaAttr}', this.value)">
                                </td>
                                <td style="text-align: center; font-weight: 700;">${item.actions.length}</td>
                                <td style="text-align: center; font-weight: 700; color: #16a085;">${item.indicadoresSet.size}</td>
                                <td>${periodBadges || '-'}</td>
                                <td style="text-align: center;">
                                    <button class="indicador-col-add-btn" onclick="exportAreaFichaPDF('${safeAreaAttr}')" style="padding: 5px 10px; font-size: 0.76rem; white-space: nowrap;">
                                        <i data-lucide="file-text" style="width: 13px;"></i> Ficha PDF
                                    </button>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        `;
    }

    lucide.createIcons();
}

window.exportAreaFichaPDF = function(areaName) {
    const areas = getGovernanceSummaryByArea();
    const entry = areas.find(a => a.area === areaName);
    if (!entry) return alert("Nenhuma ação encontrada para esta área.");

    const printWindow = window.open('', '_blank');
    let html = `<html><head><title>Ficha de Coleta e Corresponsabilidade - ${entry.area}</title><style>
        @page { size: portrait; margin: 18mm; }
        body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #2c3e50; line-height: 1.45; font-size: 12px; }
        .header { border-bottom: 2px solid #2c3e50; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 18px; }
        .meta-box { background: #f8fafc; border-left: 4px solid #9b59b6; padding: 10px 14px; margin-bottom: 16px; font-size: 12px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { border: 1px solid #d5dbe1; padding: 8px; text-align: left; vertical-align: top; font-size: 11px; }
        th { background: #2c3e50; color: #fff; }
    </style></head><body>
    <div class="header">
        <div>
            <h1>Ficha Setorial de Coleta e Execução do PLS</h1>
            <p style="margin:3px 0 0 0; color:#666; font-weight:bold;">Área Responsável: ${entry.area} • ESMPU / MPU Verde (Desafio 1.4)</p>
        </div>
        <div style="text-align:right; font-size:11px; color:#666;">Emitido em: ${new Date().toLocaleDateString('pt-BR')}</div>
    </div>
    <div class="meta-box">
        <strong>Ponto Focal / Agente de Sustentabilidade:</strong> ${entry.focalPoint || 'A designar pela chefia da área'} &nbsp;|&nbsp;
        <strong>Total de Ações:</strong> ${entry.actions.length} &nbsp;|&nbsp;
        <strong>Indicadores Sob Acompanhamento:</strong> ${entry.indicadoresSet.size} &nbsp;|&nbsp;
        <strong>Periodicidades:</strong> ${[...entry.periodicidades].join(', ') || '-'}
    </div>
    <table>
        <thead>
            <tr>
                <th style="width:14%;">Eixo</th>
                <th style="width:28%;">Ação Consolidada & Forma de Trabalho</th>
                <th style="width:16%;">Periodicidade / Base</th>
                <th style="width:18%;">Linha de Base & Meta</th>
                <th style="width:24%;">Indicadores a Informar</th>
            </tr>
        </thead>
        <tbody>
            ${entry.actions.map(act => {
                const inds = (act.indicadores || []).map(id => {
                    const f = indicadoresData.find(ind => String(ind.id) === String(id));
                    return f ? `• ${f.nome} (ID ${f.id})` : `• ID ${id}`;
                }).join('<br>') || '<em>Sem indicador vinculado</em>';
                return `<tr>
                    <td><strong>${act.eixo}</strong></td>
                    <td><strong>${act.nome}</strong><br><span style="color:#555; font-style:italic;">${act.descricao}</span></td>
                    <td>${act.periodicidade || 'Mensal'}<br><small style="color:#555;">${act.baseCalculo || '-'}</small></td>
                    <td><strong>Base:</strong> ${act.linhaBase || '-'}<br><strong>Meta:</strong> ${act.meta || '-'}</td>
                    <td>${inds}</td>
                </tr>`;
            }).join('')}
        </tbody>
    </table>
    <p style="margin-top: 22px; font-size: 10.5px; color: #666;">* Ficha gerada automaticamente pelo Assistente PLS (v05) para articulação das áreas executoras e envio periódico à Comissão de Sustentabilidade / portal sustentabilidade.site.</p>
    </body></html>`;

    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 450);
};

// Renderização do Resumo da Barra Lateral Direita
window.renderPlsSidebarSummary = function() {
    const box = document.getElementById('pls-sidebar-summary-box');
    if (!box) return;
    
    box.innerHTML = '';
    
    // Eixos selecionados
    const eixosBox = document.createElement('div');
    eixosBox.className = 'pls-summary-box-item';
    
    let eixosListHTML = '';
    if (GlobalState.plsWorkflow.selectedEixos.length === 0) {
        eixosListHTML = `<li style="font-style: italic; font-size: 0.8rem;">Nenhum eixo selecionado</li>`;
    } else {
        GlobalState.plsWorkflow.selectedEixos.forEach(eixo => {
            const color = GlobalState.customColors[eixo] || getCssVar('--accent');
            const colorHex = colorToHex(color);
            eixosListHTML += `
                <li>
                    <span style="display:flex; align-items:center; gap:6px;">
                        <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background-color:${colorHex}"></span>
                        ${eixo}
                    </span>
                </li>`;
        });
    }
    eixosBox.innerHTML = `
        <h4 style="display:flex; align-items:center; gap:6px; margin: 0 0 6px 0;"><i data-lucide="check-square" style="width:14px; color: var(--accent);"></i> Eixos no Escopo</h4>
        <ul>${eixosListHTML}</ul>
    `;
    box.appendChild(eixosBox);
    
    // Ações criadas por Eixo
    const actionsBox = document.createElement('div');
    actionsBox.className = 'pls-summary-box-item';
    
    let actionsListHTML = '';
    if (GlobalState.plsWorkflow.actions.length === 0) {
        actionsListHTML = `<li style="font-style: italic; font-size: 0.8rem;">Nenhuma ação cadastrada</li>`;
    } else {
        const countsByEixo = {};
        GlobalState.plsWorkflow.selectedEixos.forEach(e => countsByEixo[e] = 0);
        GlobalState.plsWorkflow.actions.forEach(a => {
            countsByEixo[a.eixo] = (countsByEixo[a.eixo] || 0) + 1;
        });
        
        Object.entries(countsByEixo).forEach(([eixo, count]) => {
            actionsListHTML += `<li><span>${eixo}</span><strong>${count} ação(ões)</strong></li>`;
        });
    }
    actionsBox.innerHTML = `
        <h4 style="display:flex; align-items:center; gap:6px; margin: 0 0 6px 0;"><i data-lucide="activity" style="width:14px; color: var(--accent);"></i> Ações Planejadas</h4>
        <ul>${actionsListHTML}</ul>
    `;
    box.appendChild(actionsBox);
    
    // Indicadores vinculados por Eixo
    const linkageBox = document.createElement('div');
    linkageBox.className = 'pls-summary-box-item';
    
    let linkedCount = 0;
    GlobalState.plsWorkflow.actions.forEach(a => {
        linkedCount += a.indicadores.length;
    });
    
    linkageBox.innerHTML = `
        <h4 style="display:flex; align-items:center; gap:6px; margin: 0 0 6px 0;"><i data-lucide="link" style="width:14px; color: var(--accent);"></i> Métricas de Eficácia</h4>
        <ul>
            <li><span>Métricas Vinculadas</span><strong>${linkedCount} total</strong></li>
        </ul>
    `;
    box.appendChild(linkageBox);

    // V05: Prontidão & Cobertura Taxonômica em tempo real
    const readiness = evaluatePlsReadiness();
    const readinessBox = document.createElement('div');
    readinessBox.className = 'pls-summary-box-item';
    const scoreColor = readiness.score >= 85 ? '#16a085' : (readiness.score >= 55 ? '#e67e22' : '#e74c3c');
    readinessBox.innerHTML = `
        <h4 style="display:flex; align-items:center; gap:6px; margin: 0 0 6px 0;"><i data-lucide="shield-check" style="width:14px; color: ${scoreColor};"></i> Prontidão (6 Desafios)</h4>
        <ul>
            <li><span>Índice de Prontidão</span><strong style="color:${scoreColor};">${readiness.score}%</strong></li>
            <li><span>Cobertura Taxonômica</span><strong>${readiness.coveredCount} / 17</strong></li>
            <li><span>Áreas Executoras</span><strong>${readiness.areasCount}</strong></li>
        </ul>
        <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span class="autosave-pill"><i data-lucide="check" style="width:11px; height:11px;"></i> Salvo localmente</span>
            ${GlobalState.plsWorkflow.actions.length > 0 ? `<button class="btn-pls-session" style="font-size:0.72rem; padding: 3px 8px;" onclick="setPlsStep(4)">Auditar →</button>` : ''}
        </div>
    `;
    box.appendChild(readinessBox);
    
    // Botão de Reset
    const resetBtnContainer = document.createElement('div');
    resetBtnContainer.style.marginTop = 'auto';
    resetBtnContainer.innerHTML = `
        <button class="nav-btn" style="justify-content: center; font-size: 0.85rem; padding: 10px;" onclick="resetPlsWorkflow()">
            <i data-lucide="refresh-cw"></i> Resetar Planejamento
        </button>
    `;
    box.appendChild(resetBtnContainer);
    
    lucide.createIcons();
};

window.resetPlsWorkflow = function() {
    if (confirm("Tem certeza que deseja resetar todo o planejamento? Isso apagará todos os eixos, ações e vínculos criados.")) {
        GlobalState.plsWorkflow = {
            currentStep: 1,
            selectedEixos: [],
            actions: [],
            focalPoints: {}
        };
        try { localStorage.removeItem(STORAGE_KEYS.pls); } catch (e) {}
        setPlsStep(1);
    }
};

// Funções globais chamadas por atributos onclick do catálogo de indicadores geral
window.addToPlsCart = function(indicadorId) {
    const ind = indicadoresData.find(d => String(d.id) === String(indicadorId));
    if (!ind) return;

    const eixo = ind.eixo;
    const axisActions = GlobalState.plsWorkflow.actions.filter(a => a.eixo === eixo);
    
    if (!GlobalState.plsWorkflow.selectedEixos.includes(eixo)) {
        alert(`Para vincular este indicador, primeiro selecione o eixo "${eixo}" na Etapa 1 do fluxo Monte seu PLS.`);
        navBtns.forEach(b => { if (b.getAttribute('data-target') === 'screen-monte-pls') b.click(); });
        setPlsStep(1);
        return;
    }
    
    if (axisActions.length === 0) {
        alert(`Crie pelo menos uma Ação no eixo "${eixo}" na Etapa 2 do fluxo Monte seu PLS para poder vincular indicadores.`);
        navBtns.forEach(b => { if (b.getAttribute('data-target') === 'screen-monte-pls') b.click(); });
        setPlsStep(2);
        return;
    }
    
    if (axisActions.length === 1) {
        const action = axisActions[0];
        if (!action.indicadores.includes(String(indicadorId))) {
            action.indicadores.push(String(indicadorId));
            savePlsToStorage();
            alert(`Métrica vinculada com sucesso à ação "${action.nome}"!`);
            renderIndicadores();
            renderPlsSidebarSummary();
        } else {
            alert(`Este indicador já está associado à ação "${action.nome}".`);
        }
        return;
    }
    
    // Se houver mais de uma ação neste Eixo, mostra uma seleção rápida (prompt de escolha)
    const optionsText = axisActions.map((a, idx) => `${idx + 1} - ${a.nome}`).join('\n');
    const choice = prompt(`Selecione o número da ação do eixo "${eixo}" a ser vinculada:\n\n${optionsText}`);
    if (choice) {
        const idx = parseInt(choice) - 1;
        if (idx >= 0 && idx < axisActions.length) {
            const action = axisActions[idx];
            if (!action.indicadores.includes(String(indicadorId))) {
                action.indicadores.push(String(indicadorId));
                savePlsToStorage();
                alert(`Métrica vinculada com sucesso à ação "${action.nome}"!`);
                renderIndicadores();
                renderPlsSidebarSummary();
            } else {
                alert(`Este indicador já está associado à ação "${action.nome}".`);
            }
        } else {
            alert("Opção inválida.");
        }
    }
};

// Salvar / Carregar Sessão Local
function savePlsSession() {
    if (GlobalState.plsWorkflow.selectedEixos.length === 0) {
        return alert("O planejamento está vazio. Selecione eixos e adicione ações antes de salvar.");
    }
    const dataStr = JSON.stringify(GlobalState.plsWorkflow, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    
    const exportFileDefaultName = 'sessao_PLS_assistente.json';
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
}

function loadPlsSession(file) {
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const parsed = JSON.parse(event.target.result);
            if (parsed && Array.isArray(parsed.selectedEixos) && Array.isArray(parsed.actions)) {
                GlobalState.plsWorkflow = {
                    currentStep: parsed.currentStep || 1,
                    selectedEixos: parsed.selectedEixos,
                    actions: parsed.actions,
                    focalPoints: parsed.focalPoints || {}
                };
                savePlsToStorage();
                setPlsStep(GlobalState.plsWorkflow.currentStep);
                alert("Sessão do PLS carregada com sucesso!");
            } else {
                alert("Erro: O arquivo JSON não está no formato correto da sessão do fluxo PLS.");
            }
        } catch (e) {
            alert("Erro ao ler o arquivo de sessão. Verifique o formato do arquivo JSON.");
        }
    };
    reader.readAsText(file);
}

// Exportar PLS para XLSX
function exportPlsExcel() {
    if (GlobalState.plsWorkflow.actions.length === 0) {
        return alert("Não há ações no seu PLS. Por favor, adicione ações antes de exportar.");
    }

    const exportData = [];
    GlobalState.plsWorkflow.actions.forEach(action => {
        const indNames = action.indicadores.map(id => {
            const found = indicadoresData.find(ind => String(ind.id) === String(id));
            return found ? `${found.nome} (ID: ${found.id})` : `Indicador ID: ${id}`;
        });

        exportData.push({
            'Eixo Estratégico': action.eixo,
            'Ação Consolidada (Taxonomia)': action.nome,
            'Forma de Trabalho Operacional (Ação Bruta)': action.descricao,
            'Área Responsável': action.areaResponsavel || 'Comissão de Sustentabilidade',
            'Periodicidade de Coleta': action.periodicidade || 'Mensal',
            'Base de Cálculo': action.baseCalculo || 'Total Absoluto',
            'Linha de Base (2023–2025)': action.linhaBase || 'A levantar',
            'Meta (2026–2028)': action.meta || 'A definir',
            'Origem / Tipo': action.origem || 'Personalizada',
            'Indicadores de Eficácia Vinculados': indNames.length > 0 ? indNames.join(' | ') : 'Nenhum indicador vinculado.'
        });
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    
    // Ajustar largura de colunas
    const wscols = [
        {wch: 20},
        {wch: 45},
        {wch: 55},
        {wch: 28},
        {wch: 18},
        {wch: 28},
        {wch: 28},
        {wch: 28},
        {wch: 22},
        {wch: 60}
    ];
    ws['!cols'] = wscols;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Planejamento PLS');

    // Aba 2: Matriz de Governança por Área Responsável (Desafio 1.4)
    const govRows = getGovernanceSummaryByArea().map(g => ({
        'Área Responsável': g.area,
        'Ponto Focal / Agente Setorial': g.focalPoint || 'A designar',
        'Qtd. Ações': g.actions.length,
        'Qtd. Indicadores': g.indicadoresSet.size,
        'Periodicidades': [...g.periodicidades].join(', '),
        'Ações Vinculadas': g.actions.map(a => `[${a.eixo}] ${a.nome}`).join(' | ')
    }));
    const wsGov = XLSX.utils.json_to_sheet(govRows);
    wsGov['!cols'] = [{wch: 30}, {wch: 28}, {wch: 12}, {wch: 16}, {wch: 24}, {wch: 70}];
    XLSX.utils.book_append_sheet(wb, wsGov, 'Governança por Área');

    XLSX.writeFile(wb, 'Planejamento_PLS_ESMPU_Modelo.xlsx');
}

// Exportar PLS para PDF
function exportPlsPDF() {
    if (GlobalState.plsWorkflow.actions.length === 0) {
        return alert("Não há ações no seu PLS. Por favor, adicione ações antes de exportar.");
    }

    const printWindow = window.open('', '_blank');
    let html = `<html><head><title>Plano de Logística Sustentável - PLS (ESMPU / MPU)</title><style>
        @page { size: portrait; margin: 18mm; }
        body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 0; color: #2c3e50; line-height: 1.5; }
        .header { border-bottom: 2px solid #2c3e50; padding-bottom: 15px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { color: #2c3e50; margin: 0; font-size: 20px; font-weight: 700; }
        .header p { margin: 0; font-size: 11px; color: #7f8c8d; font-weight: bold; }
        .intro { margin-bottom: 24px; font-size: 12px; color: #444; background: #f8fafc; padding: 12px 16px; border-left: 4px solid #2c3e50; border-radius: 4px; }
        
        .eixo-section { margin-bottom: 30px; page-break-inside: avoid; }
        .eixo-title { font-size: 15px; font-weight: bold; color: white; padding: 8px 16px; border-radius: 6px; margin-bottom: 14px; text-transform: uppercase; letter-spacing: 0.5px; }
        
        .action-card { border: 1px solid #e0e0e0; border-radius: 8px; padding: 14px; margin-bottom: 14px; background-color: #fcfbfa; page-break-inside: avoid; }
        .action-header { font-weight: bold; font-size: 13.5px; color: #2c3e50; margin-bottom: 6px; }
        .action-desc { font-size: 12px; color: #444; margin-bottom: 10px; font-style: italic; white-space: pre-wrap; }
        .gov-meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 10.5px; color: #555; background: #fff; padding: 8px 10px; border: 1px solid #eee; border-radius: 4px; margin-bottom: 10px; }
        
        .indicators-box { padding: 9px 12px; background-color: #fff; border-left: 3px solid #1abc9c; border-radius: 4px; }
        .indicators-title { font-weight: bold; color: #1abc9c; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; }
        .indicator-item { font-size: 11px; color: #333; margin-bottom: 2px; }
    </style></head><body>`;
    
    html += `<div class="header">`;
    html += `<div><h1>Plano de Logística Sustentável (PLS) – Modelo Estruturado</h1><p style="margin-top:4px;">Referência: Diagnóstico Institucional ESMPU 2026–2028 (Resolução CNMP nº 145/2016)</p></div>`;
    html += `<div><p>Gerado em: ${new Date().toLocaleDateString('pt-BR', {day: '2-digit', month: 'long', year: 'numeric'})}</p><p>Eixos Ativos: ${GlobalState.plsWorkflow.selectedEixos.length} | Ações: ${GlobalState.plsWorkflow.actions.length}</p></div>`;
    html += `</div>`;
    
    html += `<div class="intro">`;
    html += `<p style="margin:0;">Este documento consolida o Planejamento de Logística Sustentável construído de forma padronizada. Vincula os <strong>Eixos Temáticos</strong> às <strong>Ações Consolidadas</strong>, detalhando a <strong>Forma de Trabalho Operacional (Ação Bruta)</strong>, a <strong>Área Responsável</strong>, a <strong>Periodicidade de Coleta</strong>, a <strong>Base de Cálculo</strong>, a <strong>Linha de Base (2023–2025)</strong>, as <strong>Metas (2026–2028)</strong> e os <strong>Indicadores de Desempenho</strong>.</p>`;
    html += `</div>`;

    // V05: Quadro de Prontidão (6 Desafios) + Matriz de Governança por Área no PDF
    const readiness = evaluatePlsReadiness();
    const govAreas = getGovernanceSummaryByArea();
    html += `<div style="margin-bottom: 20px; border: 1px solid #d5dbe1; border-radius: 6px; padding: 12px 14px; background: #fcfdfd; page-break-inside: avoid;">
        <div style="font-size: 13px; font-weight: 700; color: #2c3e50; margin-bottom: 8px; border-bottom: 1px solid #e5eaef; padding-bottom: 5px;">
            Resumo Executivo de Prontidão (Superação dos 6 Desafios – Relatório 12): <span style="color:#16a085;">${readiness.score}%</span> | Cobertura Taxonômica: ${readiness.coveredCount}/17 categorias
        </div>
        <div style="font-size: 11px; color: #444; margin-bottom: 10px;">
            ${readiness.checks.map(c => `<span style="display:inline-block; margin: 2px 8px 2px 0;"><strong>${c.ref}:</strong> ${c.status === 'ok' ? '✓ Atendido' : (c.status === 'warn' ? '⚠ Atenção' : '✕ Pendente')}</span>`).join('')}
        </div>
        <div style="font-size: 12px; font-weight: 700; color: #2c3e50; margin-bottom: 6px;">Matriz de Governança e Corresponsabilidade por Área (Desafio 1.4)</div>
        <table style="width:100%; border-collapse:collapse; font-size:10.5px;">
            <thead>
                <tr style="background:#2c3e50; color:#fff;">
                    <th style="padding:5px 7px; text-align:left; border:1px solid #2c3e50;">Área Responsável</th>
                    <th style="padding:5px 7px; text-align:left; border:1px solid #2c3e50;">Ponto Focal</th>
                    <th style="padding:5px 7px; text-align:center; border:1px solid #2c3e50;">Ações</th>
                    <th style="padding:5px 7px; text-align:center; border:1px solid #2c3e50;">Indicadores</th>
                    <th style="padding:5px 7px; text-align:left; border:1px solid #2c3e50;">Periodicidades</th>
                </tr>
            </thead>
            <tbody>
                ${govAreas.map(g => `<tr>
                    <td style="padding:5px 7px; border:1px solid #dfe4ea;"><strong>${g.area}</strong></td>
                    <td style="padding:5px 7px; border:1px solid #dfe4ea;">${g.focalPoint || 'A designar'}</td>
                    <td style="padding:5px 7px; border:1px solid #dfe4ea; text-align:center;">${g.actions.length}</td>
                    <td style="padding:5px 7px; border:1px solid #dfe4ea; text-align:center;">${g.indicadoresSet.size}</td>
                    <td style="padding:5px 7px; border:1px solid #dfe4ea;">${[...g.periodicidades].join(', ') || '-'}</td>
                </tr>`).join('')}
            </tbody>
        </table>
    </div>`;

    GlobalState.plsWorkflow.selectedEixos.forEach(eixo => {
        const axisActions = GlobalState.plsWorkflow.actions.filter(a => a.eixo === eixo);
        if (axisActions.length === 0) return; // Pula eixos sem ações

        const color = GlobalState.customColors[eixo] || '#2c3e50';
        const colorHex = colorToHex(color);

        html += `<div class="eixo-section">`;
        html += `<div class="eixo-title" style="background-color: ${colorHex};">${eixo} (${axisActions.length} ações)</div>`;

        axisActions.forEach((action, idx) => {
            let indicatorsListHTML = '';
            if (action.indicadores.length === 0) {
                indicatorsListHTML = `<div class="indicator-item" style="color:#7f8c8d; font-style:italic;">Nenhum indicador de eficácia vinculado a esta ação.</div>`;
            } else {
                action.indicadores.forEach(id => {
                    const found = indicadoresData.find(ind => String(ind.id) === String(id));
                    if (found) {
                        indicatorsListHTML += `<div class="indicator-item">• <strong>${found.nome}</strong> (ID: ${found.id} | Categoria: ${found.categoria || 'Métrica'} | Requisito: ${found.requisitos || '-'})</div>`;
                    } else {
                        indicatorsListHTML += `<div class="indicator-item">• Indicador ID: ${id}</div>`;
                    }
                });
            }

            html += `
                <div class="action-card">
                    <div class="action-header">${idx + 1}. Ação Consolidada: ${action.nome} ${action.origem ? `(${action.origem})` : ''}</div>
                    <div class="action-desc"><strong>Forma de Trabalho (Ação Bruta):</strong> ${action.descricao}</div>
                    <div class="gov-meta">
                        <span><strong>Área Responsável:</strong> ${action.areaResponsavel || 'Comissão de Sustentabilidade'}</span> |
                        <span><strong>Periodicidade:</strong> ${action.periodicidade || 'Mensal'}</span> |
                        <span><strong>Base de Cálculo:</strong> ${action.baseCalculo || 'Total Absoluto'}</span> |
                        <span><strong>Linha de Base (2023–2025):</strong> ${action.linhaBase || 'A levantar'}</span> |
                        <span><strong>Meta (2026–2028):</strong> ${action.meta || 'A definir'}</span>
                    </div>
                    <div class="indicators-box">
                        <div class="indicators-title">Métricas e Indicadores de Aferição</div>
                        ${indicatorsListHTML}
                    </div>
                </div>
            `;
        });

        html += `</div>`;
    });

    html += `</body></html>`;
    
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 500);
}

function countBy(dataArray, prop) {
    const counts = {};
    dataArray.forEach(row => { let val = row[prop] || "Não Informado"; counts[val] = (counts[val] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

// ==========================================
// DIAGNÓSTICO INSTITUCIONAL ESMPU (RELATÓRIOS 10, 11 e 12)
// ==========================================
const DIAG_GAP_DATA = [
    // Resíduos Sólidos (258 nos demais órgãos | 4 na ESMPU)
    { eixo: 'Resíduos', acao: 'Ações para redução da geração de resíduos', labelCurta: 'Redução da geração de resíduos', outrosN: 118, outrosPct: 45.74, esmpuN: 2, esmpuPct: 50.0, area: 'Contratos e Serviços Gerais', period: 'Mensal', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', sugestaoBruta: 'Manter impressão frente e verso padrão e avançar na redução de copos descartáveis e papel A4.', indIds: ['17', '18', '26', '27'] },
    { eixo: 'Resíduos', acao: 'Campanhas educativas e de conscientização sobre redução, separação e destinação adequada de resíduos', labelCurta: 'Campanhas educativas e conscientização', outrosN: 52, outrosPct: 20.16, esmpuN: 2, esmpuPct: 50.0, area: 'Comunicação Social', period: 'Trimestral', baseCalc: 'Indicador de Processo / Entrega', sugestaoBruta: 'Promover campanhas internas e externas sobre uso de utensílios duráveis e descarte de resíduos especiais.', indIds: ['23'] },
    { eixo: 'Resíduos', acao: 'Logística reversa', labelCurta: 'Logística reversa', outrosN: 29, outrosPct: 11.24, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Semestral', baseCalc: 'Gravimétrico Contínuo (kg)', sugestaoBruta: 'Implantar fluxo formal de logística reversa para pilhas, baterias, lâmpadas, toners e eletroeletrônicos com pesagem e certificado de destinação.', indIds: ['38', '41', '43'] },
    { eixo: 'Resíduos', acao: 'Gestão de contratos e compras sustentáveis com a inclusão de critérios ambientais para redução de resíduos em contratações', labelCurta: 'Compras sustentáveis p/ redução de resíduos', outrosN: 28, outrosPct: 10.85, esmpuN: 0, esmpuPct: 0.0, area: 'Compras e Licitações', period: 'Trimestral', baseCalc: 'Total Absoluto', sugestaoBruta: 'Incluir cláusulas de redução de embalagens, logística reversa obrigatória e priorização de materiais reciclados/biodegradáveis nos editais.', indIds: ['28', '32'] },
    { eixo: 'Resíduos', acao: 'Implantação ou fortalecimento da coleta seletiva interna', labelCurta: 'Coleta seletiva interna', outrosN: 17, outrosPct: 6.59, esmpuN: 0, esmpuPct: 0.0, area: 'Comissão de Sustentabilidade', period: 'Mensal', baseCalc: 'Gravimétrico Contínuo (kg)', sugestaoBruta: 'Estruturar a Coleta Seletiva Cidadã (Lei 12.305/2010) com coletores padronizados, parceria com cooperativas de catadores e compostagem orgânica.', indIds: ['37', '39', '40', '46', '48'] },
    { eixo: 'Resíduos', acao: 'Monitoramento do consumo, descarte e demais ações que gerem resíduos ou que reduzam a geração', labelCurta: 'Monitoramento gravimétrico de resíduos', outrosN: 14, outrosPct: 5.43, esmpuN: 0, esmpuPct: 0.0, area: 'Contratos e Serviços Gerais', period: 'Mensal', baseCalc: 'Gravimétrico Contínuo (kg)', sugestaoBruta: 'Instituir rotina de pesagem gravimétrica contínua (em kg) das frações recicláveis, orgânicas (compostagem) e rejeitos enviados a aterro sanitário.', indIds: ['44', '45', '47', '48'] },

    // Água (76 nos demais órgãos | 2 na ESMPU)
    { eixo: 'Água', acao: 'Adequação/substituição de sistemas/equipamentos visando maior eficiência hidráulica', labelCurta: 'Eficiência hidráulica', outrosN: 31, outrosPct: 40.79, esmpuN: 2, esmpuPct: 100.0, area: 'Engenharia e Manutenção', period: 'Semestral', baseCalc: 'Total Absoluto', sugestaoBruta: 'Instalar redutores de pressão nas torneiras dos andares mais baixos e utilizar irrigador automático nos jardins do térreo.', indIds: ['9', '10'] },
    { eixo: 'Água', acao: 'Campanhas de conscientização para redução do consumo/Uso racional da água', labelCurta: 'Campanhas de uso racional', outrosN: 21, outrosPct: 27.63, esmpuN: 0, esmpuPct: 0.0, area: 'Comunicação Social', period: 'Semestral', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', sugestaoBruta: 'Realizar campanhas periódicas de sensibilização e sinalização em sanitários/copas para servidores, alunos e terceirizados sobre uso racional da água.', indIds: ['49'] },
    { eixo: 'Água', acao: 'Monitoramento sistemático do consumo de água e identificação de desperdícios', labelCurta: 'Monitoramento do consumo', outrosN: 14, outrosPct: 18.42, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Mensal', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', sugestaoBruta: 'Acompanhar mensalmente as faturas e leituras de hidrômetros (m³ total, per capita e por m²), com protocolo rápido de detecção de vazamentos.', indIds: ['9', '10', '11', '14', '49'] },
    { eixo: 'Água', acao: 'Captação e aproveitamento de águas pluviais para fins não potáveis', labelCurta: 'Captação de águas pluviais', outrosN: 5, outrosPct: 6.58, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Anual', baseCalc: 'Total Absoluto', sugestaoBruta: 'Implantar sistema de captação e armazenamento de águas pluviais para irrigação dos jardins e lavagem de áreas externas.', indIds: ['50'] },
    { eixo: 'Água', acao: 'Reúso de água para fins não potáveis', labelCurta: 'Reúso para fins não potáveis', outrosN: 3, outrosPct: 3.95, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Anual', baseCalc: 'Total Absoluto', sugestaoBruta: 'Aproveitar água de condensação de sistemas de climatização ou águas cinzas tratadas para fins não potáveis.', indIds: ['12'] },
    { eixo: 'Água', acao: 'Gestão de contratos e compras sustentáveis com a inclusão de critérios ambientais para aquisição de equipamentos de maior eficiência hidráulica', labelCurta: 'Compras sustentáveis / eficiência hidráulica', outrosN: 2, outrosPct: 2.63, esmpuN: 0, esmpuPct: 0.0, area: 'Compras e Licitações', period: 'Anual', baseCalc: 'Por Área Construída (m²)', sugestaoBruta: 'Exigir nos termos de referência de obras e manutenção predial metais sanitários economizadores, arejadores e descargas de duplo fluxo.', indIds: ['13'] },

    // Energia Elétrica (52 nos demais órgãos | 4 na ESMPU)
    { eixo: 'Energia Elétrica', acao: 'Campanhas de uso racional de energia elétrica', labelCurta: 'Uso racional de energia', outrosN: 16, outrosPct: 30.77, esmpuN: 1, esmpuPct: 25.0, area: 'Comunicação Social', period: 'Trimestral', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', sugestaoBruta: 'Conscientizar o público interno sobre a necessidade de desligar luminárias, ar-condicionado e computadores quando não estiverem em uso.', indIds: ['2'] },
    { eixo: 'Energia Elétrica', acao: 'Monitoramento sistemático do consumo de energia elétrica e identificação de desperdícios', labelCurta: 'Monitoramento do consumo', outrosN: 14, outrosPct: 26.92, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Mensal', baseCalc: 'Por Área Construída (m²)', sugestaoBruta: 'Realizar acompanhamento mensal sistemático do consumo ativo/reativo (kWh total, per capita e por m²) e auditoria de faturas para identificar desvios.', indIds: ['1', '2', '3', '4', '7'] },
    { eixo: 'Energia Elétrica', acao: 'Gestão de contratos e compras sustentáveis com a inclusão de critérios ambientais para aquisição de equipamentos de maior eficiência energética em contratações', labelCurta: 'Compras sustentáveis / eficiência energética', outrosN: 10, outrosPct: 19.23, esmpuN: 1, esmpuPct: 25.0, area: 'Compras e Licitações', period: 'Trimestral', baseCalc: 'Total Absoluto', sugestaoBruta: 'Inserir exigência de eficiência energética mínima (Selo Procel / ENCE A) nos termos de referência de aquisições, sempre que possível.', indIds: ['4', '7'] },
    { eixo: 'Energia Elétrica', acao: 'Implantação/adequação de sistemas de energia renovável', labelCurta: 'Energia renovável', outrosN: 9, outrosPct: 17.31, esmpuN: 0, esmpuPct: 0.0, area: 'Engenharia e Manutenção', period: 'Mensal', baseCalc: 'Total Absoluto', sugestaoBruta: 'Expandir a geração solar fotovoltaica e monitorar separadamente a geração limpa (kWh) e sua participação percentual na matriz da Escola.', indIds: ['5'] },
    { eixo: 'Energia Elétrica', acao: 'Adequação/substituição de sistemas/equipamentos visando maior eficiência energética', labelCurta: 'Eficiência energética', outrosN: 3, outrosPct: 5.77, esmpuN: 2, esmpuPct: 50.0, area: 'Engenharia e Manutenção', period: 'Semestral', baseCalc: 'Total Absoluto', sugestaoBruta: 'Instalar sensor de presença e fotovoltaico na garagem; individualizar circuito de iluminação comum para permitir escolha de lâmpadas pontuais.', indIds: ['6', '8'] }
];

const DIAG_DESAFIOS_REL12 = [
    {
        num: '1.1',
        fase: 'Formulacao',
        icone: 'database',
        cor: '#3498db',
        titulo: 'Construir o diagnóstico e a linha de base',
        problema: 'Todo PLS parte de um retrato do consumo e das práticas da instituição, mas os dados encontram-se dispersos entre áreas e sistemas administrativos internos. Além disso, unidades instaladas em prédios compartilhados não dispõem de medição individualizada própria.',
        evidencia: 'ESMPU (levantamento 2023–2025 + escuta interna [1, p. 11–14]); MPF (sistemas internos [4, p. 14]); MPT (formulários padronizados e rateio em prédios compartilhados [3, p. 3–4]).',
        solucoesPraticas: [
            '1) Protocolo Unificado de Linha de Base (3 Exercícios): Consolidar as faturas e registros dos últimos 3 anos em planilha/formulário único antes de fixar metas.',
            '2) Regra Prática para Prédios Compartilhados: Na ausência de hidrômetro ou medidor exclusivo, adotar o rateio proporcional por área ocupada (m²) ou por população residente da unidade.',
            '3) Registro de Marco Zero no PLS: Documentar explicitamente a Linha de Base (2023–2025) dentro de cada ação cadastrada no plano.'
        ],
        ferramentaAcao: 'Calculadora de Rateio para Prédios Compartilhados + Monitoramento & Coleta Padronizada (sustentabilidade.site) + campo "Linha de Base 2023–2025" auditado no Monte seu PLS.',
        targetTab: 'screen-coleta',
        targetLabel: 'Abrir Coleta & Linha de Base'
    },
    {
        num: '1.2',
        fase: 'Formulacao',
        icone: 'ruler',
        cor: '#e74c3c',
        titulo: 'Definir indicadores e metas adequados (Bases de Cálculo e Gravimetria)',
        problema: 'As instituições adotam bases de cálculo distintas (consumo total, per capita ou por m²), sendo a população de referência crítica em unidades com público flutuante (como escolas). O eixo Resíduos concentra a maior dificuldade: tende a ser medido por indicadores de processo (campanhas/planos) e não pela quantidade em kg gerada ou destinada.',
        evidencia: 'PLS ESMPU ("consolidar e amadurecer indicadores e metas" [1, p. 15, 17–19]); Relatório MASA/MPT (revisão de metas no 1º ano [3, p. 52]); PLS MPF [4, p. 21–22].',
        solucoesPraticas: [
            '1) População Equivalente para Público Flutuante: Adotar fórmula ponderada (Pop. Fixa + Público Flutuante × Fator de Permanência) combinada com indicador por Área Construída (m²).',
            '2) Transição Gradual Processo → Gravimetria em Resíduos: Manter indicadores de processo no 1º trimestre, mas instituir pesagem por amostragem/coleta (em kg) para Recicláveis (cooperativas), Orgânicos (compostagem) e Rejeitos (aterro).',
            '3) Revisão Anual Calibrada: Prever janela formal de recalibragem das metas após os primeiros 12 meses de série histórica.'
        ],
        ferramentaAcao: '7 novos indicadores gravimétricos em kg (IDs 44 a 50) no Catálogo + Simulador de Base de Cálculo e Público Flutuante abaixo.',
        targetTab: 'screen-indicadores',
        targetLabel: 'Explorar 50 Indicadores (IDs 44–50)'
    },
    {
        num: '1.3',
        fase: 'Formulacao',
        icone: 'layers',
        cor: '#e67e22',
        titulo: 'Padronizar conceitos, estruturas e nomenclaturas',
        problema: 'Cada instituição estrutura seu plano de forma própria (diretrizes/objetivos na ESMPU, matrizes de referência no MPF, eixos/subeixos no MPT), com horizontes de 2, 3 ou 6 anos, e descreve ações equivalentes sob nomenclaturas heterogêneas, dificultando comparar resultados e reaproveitar boas práticas.',
        evidencia: 'PLS ESMPU 2026–2028 [1, p. 7–8]; PLS MPF 2024–2026 [4, p. 7–8, 13]; Relatório MASA/MPT 2025–2030 [3, p. 4–5, 11, 13].',
        solucoesPraticas: [
            '1) Camada Dupla (Ação Bruta × Ação Consolidada): Preservar a redação operacional própria da unidade ("Ação Bruta / Forma de Trabalho"), mas vinculá-la obrigatoriamente a uma das 17 categorias da Taxonomia Padronizada ("Ação Consolidada").',
            '2) Catálogo Interinstitucional de Boas Práticas: Consultar as 257 ações mapeadas de 14 instituições antes de redigir novas ações.',
            '3) Alinhamento Normativo CNMP/SEGES: Mapear cada eixo do plano local aos referenciais da Resolução CNMP nº 145/2016.'
        ],
        ferramentaAcao: 'Taxonomia unificada de 17 Ações Consolidadas integrada ao dropdown da Etapa 2 do assistente "Monte seu PLS".',
        targetTab: 'screen-monte-pls',
        targetLabel: 'Testar Taxonomia no Monte seu PLS'
    },
    {
        num: '1.4',
        fase: 'Sustentacao',
        icone: 'users',
        cor: '#9b59b6',
        titulo: 'Articular as áreas executoras e engajar as unidades',
        problema: 'O PLS é coordenado por uma instância central (Comissão/Assessoria de Sustentabilidade), mas executado de forma distribuída por Compras, Contratos, Engenharia, Comunicação, Gestão de Pessoas e TI. Manter essas áreas engajadas na execução e no envio de dados é um ponto crítico.',
        evidencia: 'PLS ESMPU ("engajamento sistemático de suas unidades" entre os pontos a fortalecer [1, p. 7, 10, 14]); PLS MPF (rede de agentes de sustentabilidade [4, p. 16–17]).',
        solucoesPraticas: [
            '1) Matriz de Corresponsabilidade por Ação/Indicador: Definir nominalmente a Área Responsável (Engenharia, Compras, Contratos, Comunicação, TI) no momento da criação de cada ação do PLS.',
            '2) Ponto Focal / Agente de Sustentabilidade Setorial: Designar 1 representante técnico em cada secretaria/área estratégica para validar os dados do seu setor.',
            '3) Devolutiva Visual Rápida: Compartilhar os gráficos do painel nas reuniões trimestrais para que as áreas enxerguem o resultado prático dos dados enviados.'
        ],
        ferramentaAcao: 'Seletor de "Área Responsável" na Etapa 2 + Matriz de Corresponsabilidade, cadastro de Pontos Focais e Fichas Setoriais em PDF na Etapa 4 do Monte seu PLS.',
        targetTab: 'screen-monte-pls',
        targetLabel: 'Ver Governança no Monte seu PLS'
    },
    {
        num: '1.5',
        fase: 'Sustentacao',
        icone: 'calendar-clock',
        cor: '#16a085',
        titulo: 'Transformar o monitoramento em rotina institucional',
        problema: 'Prever o acompanhamento no texto do plano é mais simples do que operacionalizá-lo. O monitoramento exige coleta, consolidação, validação e publicação recorrentes, além da manutenção de séries históricas comparáveis quando critérios mudam ao longo dos anos.',
        evidencia: 'PLS ESMPU 2016 [2, p. 9, 11, 15] e PLS 2026–2028 (previsão de monitoramento mensal, painel e relatório anual [1, p. 24–25]); MPT [3, p. 3–4].',
        solucoesPraticas: [
            '1) Calendário Fixo de Coleta por Natureza do Dado: Mensal para faturas (Energia kWh, Água m³ e pesagem de Resíduos kg); Trimestral para Contratos e Campanhas; Anual para balanço do PLS.',
            '2) Preservação da Série Histórica Comparável: Ao alterar um critério, manter o registro da população de referência e área (m²) de cada período para recalcular índices sem quebrar a série.',
            '3) Relatório Padronizado de 1 Clique: Emitir boletins trimestrais em PDF/XLSX diretamente do painel para instrução do processo SEI de acompanhamento.'
        ],
        ferramentaAcao: 'Série histórica 2023–2026 pré-estruturada na aba Monitoramento com cálculo automático de taxas e exportação PDF/XLSX.',
        targetTab: 'screen-coleta',
        targetLabel: 'Ver Rotina de Monitoramento'
    },
    {
        num: '1.6',
        fase: 'Sustentacao',
        icone: 'cpu',
        cor: '#2c3e50',
        titulo: 'Dispor de ferramentas abertas e capacidades técnicas',
        problema: 'A dependência de softwares proprietários de BI e de licenças pagas, somada à necessidade de capacitação técnica complexa para operá-los, condiciona e frequentemente paralisa o ritmo de implantação do monitoramento nas unidades públicas.',
        evidencia: 'PLS ESMPU 2026–2028 (previsão de adoção de painéis de BI [1, p. 22–23]); PLS MPF 2024–2026 [4, p. 13].',
        solucoesPraticas: [
            '1) Adoção de Arquitetura Web Aberta (Zero Licença): Utilizar aplicação client-side em HTML/JS/XLSX que roda em qualquer navegador padrão, sem custo de licenciamento.',
            '2) Templates Pré-Configurados (Pronto para Uso): Disponibilizar o template "PLS Modelo ESMPU" já preenchido, evitando que a equipe comece do zero.',
            '3) Kit de Transferência Tecnológica Autônomo: Entregar código-fonte aberto, lançador local automatizado (iniciar_painel.bat) e manual ilustrado passo a passo.'
        ],
        ferramentaAcao: 'Painel BI + Assistente PLS 100% aberto com salvamento automático local, Modo Apresentação, Guia Rápido e templates "PLS ESMPU" em 1 clique.',
        targetTab: 'screen-diagnostico',
        targetLabel: 'Ver Diagnóstico & Templates'
    }
];

var desafiosFilterMode = 'all';
var desafiosChecklistState = [true, true, true, true, false, true, true, false, true, false, true, true];

const DESAFIOS_CHECKLIST_ITEMS = [
    { id: 0, ref: '1.1', texto: 'Levantamento das faturas/consumos dos últimos 3 exercícios (Linha de Base 2023–2025) consolidado.' },
    { id: 1, ref: '1.1', texto: 'Critério de medição individualizada ou rateio por m² definido para prédios/áreas da unidade.' },
    { id: 2, ref: '1.2', texto: 'População de referência (fixa + peso do público flutuante) e área construída (m²) homologadas.' },
    { id: 3, ref: '1.2', texto: 'Balança ou protocolo de pesagem gravimétrica (em kg) implantado para recicláveis, orgânicos e rejeitos.' },
    { id: 4, ref: '1.2', texto: 'Janela anual de revisão e calibragem de metas prevista no cronograma da Comissão de Sustentabilidade.' },
    { id: 5, ref: '1.3', texto: 'Ações operacionais do plano local mapeadas nas 17 categorias da Taxonomia de Ações Consolidadas.' },
    { id: 6, ref: '1.3', texto: 'Consulta de benchmarking realizada junto à base de 257 iniciativas do MPU e demais órgãos.' },
    { id: 7, ref: '1.4', texto: 'Pontos focais designados nas áreas executoras (Engenharia, Compras, Contratos, Comunicação, TI).' },
    { id: 8, ref: '1.4', texto: 'Área Responsável vinculada nominalmente a cada ação e indicador do PLS.' },
    { id: 9, ref: '1.5', texto: 'Rotina mensal de lançamento de dados (kWh, m³ e kg de resíduos) em execução contínua.' },
    { id: 10, ref: '1.5', texto: 'Emissão trimestral/anual de relatórios auditáveis (PDF/XLSX) para acompanhamento no SEI.' },
    { id: 11, ref: '1.6', texto: 'Ferramenta aberta de BI e Assistente PLS transferida e operacional sem dependência de licenças pagas.' }
];

function initDiagnosticoESMPU() {
    loadChecklistFromStorage();
    renderDiagnosticoCharts();
    renderGapAnalysisTable();
    renderEsmpuConsolidationTable();
    renderDesafiosScreen();
    runBaseCalculoSimulator();
    runRateioSimulator();
    renderDesafiosChecklist();
    renderPresentationMatrix();
}

window.toggleDiagSavedArchive = function() {
    const container = document.getElementById('diag-saved-archive-container');
    const lbl = document.getElementById('lbl-toggle-diag-archive');
    if (!container) return;
    const isHidden = container.style.display === 'none';
    container.style.display = isHidden ? 'block' : 'none';
    if (lbl) {
        lbl.textContent = isHidden
            ? 'Ocultar Dados Preliminares Guardados'
            : 'Consultar Dados Preliminares Guardados (Prévia Documental)';
    }
    if (isHidden) {
        setTimeout(() => {
            renderDiagnosticoCharts();
            Object.values(charts).forEach(c => { if (c && c.resize) c.resize(); });
            lucide.createIcons();
        }, 80);
    }
};

function renderDiagnosticoCharts() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'escuro' || document.documentElement.getAttribute('data-theme') === 'contraste';
    const textColor = isDark ? '#ffffff' : '#2c3e50';

    const commonPlugins = {
        legend: {
            display: true,
            position: 'bottom',
            labels: { color: getCssVar('--text-main'), font: { weight: '600', size: 11 } }
        },
        datalabels: {
            color: textColor,
            font: { weight: 'bold', size: 10 },
            formatter: (v) => v + '%',
            anchor: 'end',
            align: 'end'
        }
    };

    // Gráfico 01 - Eixos
    createOrUpdateChart('chart-diag-eixos', 'bar', ['Resíduos', 'Água', 'Energia Elétrica'], [
        { label: 'Demais órgãos (n = 386)', data: [66.84, 19.69, 13.47], backgroundColor: '#1f77b4', borderRadius: 4 },
        { label: 'ESMPU (n = 10)', data: [40.0, 20.0, 40.0], backgroundColor: '#ff7f0e', borderRadius: 4 }
    ], 'diagEixos', 'Eixo', {
        scales: {
            y: { beginAtZero: true, max: 80, ticks: { color: getCssVar('--text-muted'), callback: v => v + '%' }, grid: { color: getCssVar('--border-glass') } },
            x: { ticks: { color: getCssVar('--text-main') }, grid: { display: false } }
        },
        plugins: commonPlugins
    });
    if (charts.diagEixos) { charts.diagEixos.options.plugins.legend.display = true; charts.diagEixos.update(); }

    // Gráfico 02 - Resíduos
    const resItems = DIAG_GAP_DATA.filter(d => d.eixo === 'Resíduos');
    createOrUpdateChart('chart-diag-residuos', 'bar', resItems.map(d => d.labelCurta), [
        { label: 'ESMPU (n = 4)', data: resItems.map(d => d.esmpuPct), backgroundColor: '#ff7f0e', borderRadius: 4 },
        { label: 'Demais órgãos (n = 258)', data: resItems.map(d => d.outrosPct), backgroundColor: '#1f77b4', borderRadius: 4 }
    ], 'diagResiduos', 'Eixo', {
        indexAxis: 'y',
        scales: {
            x: { beginAtZero: true, max: 62, ticks: { color: getCssVar('--text-muted'), callback: v => v + '%' }, grid: { color: getCssVar('--border-glass') } },
            y: { ticks: { color: getCssVar('--text-main'), font: { size: 10 } }, grid: { display: false } }
        },
        plugins: commonPlugins
    });
    if (charts.diagResiduos) { charts.diagResiduos.options.plugins.legend.display = true; charts.diagResiduos.update(); }

    // Gráfico 03 - Água
    const aguaItems = DIAG_GAP_DATA.filter(d => d.eixo === 'Água');
    createOrUpdateChart('chart-diag-agua', 'bar', aguaItems.map(d => d.labelCurta), [
        { label: 'ESMPU (n = 2)', data: aguaItems.map(d => d.esmpuPct), backgroundColor: '#ff7f0e', borderRadius: 4 },
        { label: 'Demais órgãos (n = 76)', data: aguaItems.map(d => d.outrosPct), backgroundColor: '#1f77b4', borderRadius: 4 }
    ], 'diagAgua', 'Eixo', {
        indexAxis: 'y',
        scales: {
            x: { beginAtZero: true, max: 112, ticks: { color: getCssVar('--text-muted'), callback: v => v + '%' }, grid: { color: getCssVar('--border-glass') } },
            y: { ticks: { color: getCssVar('--text-main'), font: { size: 10 } }, grid: { display: false } }
        },
        plugins: commonPlugins
    });
    if (charts.diagAgua) { charts.diagAgua.options.plugins.legend.display = true; charts.diagAgua.update(); }

    // Gráfico 04 - Energia Elétrica
    const engItems = DIAG_GAP_DATA.filter(d => d.eixo === 'Energia Elétrica');
    createOrUpdateChart('chart-diag-energia', 'bar', engItems.map(d => d.labelCurta), [
        { label: 'ESMPU (n = 4)', data: engItems.map(d => d.esmpuPct), backgroundColor: '#ff7f0e', borderRadius: 4 },
        { label: 'Demais órgãos (n = 52)', data: engItems.map(d => d.outrosPct), backgroundColor: '#1f77b4', borderRadius: 4 }
    ], 'diagEnergia', 'Eixo', {
        indexAxis: 'y',
        scales: {
            x: { beginAtZero: true, max: 62, ticks: { color: getCssVar('--text-muted'), callback: v => v + '%' }, grid: { color: getCssVar('--border-glass') } },
            y: { ticks: { color: getCssVar('--text-main'), font: { size: 10 } }, grid: { display: false } }
        },
        plugins: commonPlugins
    });
    if (charts.diagEnergia) { charts.diagEnergia.options.plugins.legend.display = true; charts.diagEnergia.update(); }
}

window.filterGapTable = function(mode) {
    gapFilterMode = mode;
    renderGapAnalysisTable();
};

function renderGapAnalysisTable() {
    const tbody = document.getElementById('diag-gap-tbody');
    if (!tbody) return;

    let items = DIAG_GAP_DATA;
    if (gapFilterMode === 'covered') items = DIAG_GAP_DATA.filter(d => d.esmpuN > 0);
    if (gapFilterMode === 'gap') items = DIAG_GAP_DATA.filter(d => d.esmpuN === 0);

    tbody.innerHTML = items.map((item, idx) => {
        const cor = colorToHex(GlobalState.customColors[item.eixo] || getCssVar('--accent'));
        const isCovered = item.esmpuN > 0;
        const statusBadge = isCovered
            ? `<span style="background: rgba(26, 188, 156, 0.15); color: #16a085; padding: 4px 10px; border-radius: 12px; font-size: 0.76rem; font-weight: 700;">✓ Contemplada (${item.esmpuN})</span>`
            : `<span style="background: rgba(231, 76, 60, 0.15); color: #e74c3c; padding: 4px 10px; border-radius: 12px; font-size: 0.76rem; font-weight: 700;">⚠ Lacuna Temática (0)</span>`;

        const alreadyInPls = GlobalState.plsWorkflow.actions.some(a => a.eixo === item.eixo && a.nome === item.acao);
        const actionBtn = alreadyInPls
            ? `<button class="indicador-col-add-btn added" disabled><i data-lucide="check" style="width: 14px;"></i> No PLS</button>`
            : `<button class="indicador-col-add-btn" onclick="addGapRecommendationToPls(${DIAG_GAP_DATA.indexOf(item)})"><i data-lucide="plus" style="width: 14px;"></i> ${isCovered ? 'Adicionar' : 'Suprir Lacuna'}</button>`;

        return `
            <tr>
                <td><span class="eixo-badge" style="background-color: ${cor};">${item.eixo}</span></td>
                <td style="font-weight: 600; color: var(--text-main); font-size: 0.88rem;">${item.acao}</td>
                <td style="text-align: center; font-size: 0.85rem;"><strong>${item.outrosN}</strong> (${item.outrosPct}%)</td>
                <td style="text-align: center; font-size: 0.85rem;"><strong>${item.esmpuN}</strong> (${item.esmpuPct}%)</td>
                <td style="text-align: center;">${statusBadge}</td>
                <td style="text-align: center;">${actionBtn}</td>
            </tr>
        `;
    }).join('');
    lucide.createIcons();
}

window.addGapRecommendationToPls = function(gapIdx) {
    const item = DIAG_GAP_DATA[gapIdx];
    if (!item) return;

    if (!GlobalState.plsWorkflow.selectedEixos.includes(item.eixo)) {
        GlobalState.plsWorkflow.selectedEixos.push(item.eixo);
    }

    const newAction = {
        id: 'action_gap_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        eixo: item.eixo,
        nome: item.acao,
        descricao: item.sugestaoBruta,
        areaResponsavel: item.area,
        periodicidade: item.period,
        baseCalculo: item.baseCalc,
        linhaBase: 'Diagnóstico 2023–2025 (Unidade Piloto ESMPU)',
        meta: item.esmpuN > 0 ? 'Manter e expandir cobertura até 2028' : 'Implantar até 2027 (Recomendação da Pesquisa)',
        origem: item.esmpuN > 0 ? 'PLS ESMPU 2026–2028' : 'Recomendação Pesquisa (Lacuna)',
        indicadores: [...item.indIds]
    };

    GlobalState.plsWorkflow.actions.push(newAction);
    savePlsToStorage();
    renderGapAnalysisTable();
    renderPlsSidebarSummary();
    alert(`Ação "${item.labelCurta}" adicionada ao Monte seu PLS com ${item.indIds.length} indicador(es) vinculado(s)!`);
};

function renderEsmpuConsolidationTable() {
    const tbody = document.getElementById('diag-esmpu-actions-tbody');
    if (!tbody) return;

    const esmpuRows = rawData.filter(d => String(d['Unidade']).toUpperCase() === 'ESMPU');
    tbody.innerHTML = esmpuRows.map(r => {
        const cor = colorToHex(GlobalState.customColors[r['Eixo']] || getCssVar('--accent'));
        return `
            <tr>
                <td><span class="eixo-badge" style="background-color: ${cor};">${r['Eixo']}</span></td>
                <td style="font-size: 0.84rem; color: var(--text-main);">${r['Iniciativa BRUTA']}</td>
                <td style="font-size: 0.82rem; color: var(--text-muted); font-weight: 600;">${r['Iniciativa consolidada']}</td>
            </tr>
        `;
    }).join('');
}

window.filterDesafiosCards = function(mode) {
    desafiosFilterMode = mode;
    const bAll = document.getElementById('btn-des-filter-all');
    const bPlan = document.getElementById('btn-des-filter-planejamento');
    const bExec = document.getElementById('btn-des-filter-execucao');
    if (bAll) bAll.className = mode === 'all' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    if (bPlan) bPlan.className = mode === 'Formulacao' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    if (bExec) bExec.className = mode === 'Sustentacao' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    renderDesafiosScreen();
};

function renderDesafiosScreen() {
    const grid = document.getElementById('desafios-detailed-grid');
    if (!grid) return;

    const filtered = desafiosFilterMode === 'all'
        ? DIAG_DESAFIOS_REL12
        : DIAG_DESAFIOS_REL12.filter(d => d.fase === desafiosFilterMode);

    grid.innerHTML = filtered.map(d => {
        const faseBadge = d.fase === 'Formulacao'
            ? `<span style="background: rgba(52, 152, 219, 0.15); color: #2980b9; padding: 3px 10px; border-radius: 12px; font-size: 0.72rem; font-weight: 700;">Etapa 1: Formulação & Padronização</span>`
            : `<span style="background: rgba(22, 160, 133, 0.15); color: #16a085; padding: 3px 10px; border-radius: 12px; font-size: 0.72rem; font-weight: 700;">Etapa 2: Articulação, Rotina & Sustentação</span>`;

        const solucoesList = d.solucoesPraticas.map(s => `<li style="margin-bottom: 5px; line-height: 1.4;">${s}</li>`).join('');

        return `
            <div class="glass-panel" style="display: flex; flex-direction: column; justify-content: space-between; border-top: 4px solid ${d.cor}; padding: 18px;">
                <div>
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
                        <span style="display: inline-flex; align-items: center; gap: 6px; font-weight: 800; font-size: 0.85rem; color: ${d.cor}; text-transform: uppercase;">
                            <i data-lucide="${d.icone}" style="width: 16px; height: 16px;"></i> Desafio ${d.num}
                        </span>
                        ${faseBadge}
                    </div>
                    <h3 style="font-size: 1.05rem; margin-bottom: 10px; color: var(--text-main);">${d.titulo}</h3>
                    
                    <div style="background: rgba(231, 76, 60, 0.06); border-left: 3px solid #e74c3c; padding: 10px 12px; border-radius: 6px; margin-bottom: 10px; font-size: 0.83rem; color: var(--text-main);">
                        <strong style="color: #c0392b; display: block; margin-bottom: 3px;">⚠ Como a dificuldade se manifesta na prática:</strong>
                        ${d.problema}
                        <div style="margin-top: 6px; font-size: 0.76rem; color: var(--text-muted); font-style: italic;">
                            <strong>Fontes documentais (Rel. 12):</strong> ${d.evidencia}
                        </div>
                    </div>

                    <div style="background: rgba(22, 160, 133, 0.06); border-left: 3px solid #16a085; padding: 10px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 0.82rem; color: var(--text-main);">
                        <strong style="color: #16a085; display: block; margin-bottom: 5px;">✓ Protocolo de Soluções Práticas Recomendadas:</strong>
                        <ul style="list-style: none; padding-left: 0; margin: 0;">
                            ${solucoesList}
                        </ul>
                    </div>
                </div>

                <div style="border-top: 1px dashed var(--border-glass); padding-top: 10px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
                    <span style="font-size: 0.77rem; color: var(--text-muted); flex: 1;">
                        <strong>Na Ferramenta:</strong> ${d.ferramentaAcao}
                    </span>
                    <button class="indicador-col-add-btn" onclick="document.querySelector('[data-target=\\'${d.targetTab}\\']').click()" style="white-space: nowrap; padding: 6px 12px;">
                        <i data-lucide="arrow-right-circle" style="width: 14px;"></i> ${d.targetLabel}
                    </button>
                </div>
            </div>
        `;
    }).join('');
    lucide.createIcons();
}

window.runBaseCalculoSimulator = function() {
    const box = document.getElementById('sim-results-box');
    if (!box) return;

    const popFixa = parseFloat(document.getElementById('sim-pop-fixa')?.value) || 0;
    const popFlut = parseFloat(document.getElementById('sim-pop-flut')?.value) || 0;
    const pesoFlut = (parseFloat(document.getElementById('sim-peso-flut')?.value) || 0) / 100;
    const areaM2 = parseFloat(document.getElementById('sim-area-m2')?.value) || 1;
    const kwh = parseFloat(document.getElementById('sim-kwh')?.value) || 0;
    const m3 = parseFloat(document.getElementById('sim-m3')?.value) || 0;
    const kg = parseFloat(document.getElementById('sim-kg')?.value) || 0;

    const popEquivalente = Math.max(1, Math.round(popFixa + (popFlut * pesoFlut)));
    const popApenasFixa = Math.max(1, popFixa);

    const kwhPerCapitaFixa = (kwh / popApenasFixa).toFixed(1);
    const kwhPerCapitaEq = (kwh / popEquivalente).toFixed(1);
    const kwhPorM2 = (kwh / areaM2).toFixed(2);

    const m3PerCapitaEq = (m3 / popEquivalente).toFixed(2);
    const kgPerCapitaEq = (kg / popEquivalente).toFixed(2);
    const distorcaoPct = popFixa > 0 ? (((popEquivalente - popFixa) / popFixa) * 100).toFixed(1) : '0.0';

    box.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; padding-bottom: 8px; border-bottom: 1px solid var(--border-glass);">
            <span><strong>População Equivalente Ponderada:</strong> <strong style="color: var(--accent); font-size: 1rem;">${popEquivalente} pessoas</strong> <small style="color:var(--text-muted);">(${popFixa} fixos + ${Math.round(popFlut * pesoFlut)} equiv. flutuantes)</small></span>
            <span style="background: rgba(230, 126, 34, 0.15); color: #d35400; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; font-weight: 700;">Evita distorção de +${distorcaoPct}% no consumo per capita</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px;">
            <div style="background: var(--bg-glass); padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-glass);">
                <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">ENERGIA ELÉTRICA</div>
                <div style="font-weight: 700; color: var(--text-main);">${kwhPerCapitaEq} kWh/hab.eq <small style="color:var(--text-muted); font-weight:normal;">(vs ${kwhPerCapitaFixa} só fixo)</small></div>
                <div style="font-size: 0.76rem; color: #16a085; font-weight: 600;">Por Área: ${kwhPorM2} kWh/m²</div>
            </div>
            <div style="background: var(--bg-glass); padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-glass);">
                <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">ÁGUA E ESGOTO</div>
                <div style="font-weight: 700; color: var(--text-main);">${m3PerCapitaEq} m³/hab.eq</div>
                <div style="font-size: 0.76rem; color: #16a085; font-weight: 600;">Por Área: ${(m3 / areaM2).toFixed(3)} m³/m²</div>
            </div>
            <div style="background: var(--bg-glass); padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-glass);">
                <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">RESÍDUOS (GRAVIMETRIA)</div>
                <div style="font-weight: 700; color: var(--text-main);">${kgPerCapitaEq} kg/hab.eq</div>
                <div style="font-size: 0.76rem; color: #16a085; font-weight: 600;">Meta: Desvio de Aterro > 60%</div>
            </div>
        </div>
    `;
};

window.switchSimulatorTab = function(tab) {
    const pFlut = document.getElementById('sim-pane-flutuante');
    const pRat = document.getElementById('sim-pane-rateio');
    const bFlut = document.getElementById('btn-sim-tab-flutuante');
    const bRat = document.getElementById('btn-sim-tab-rateio');
    if (pFlut) pFlut.style.display = tab === 'flutuante' ? 'block' : 'none';
    if (pRat) pRat.style.display = tab === 'rateio' ? 'block' : 'none';
    if (bFlut) bFlut.className = tab === 'flutuante' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    if (bRat) bRat.className = tab === 'rateio' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    if (tab === 'rateio') runRateioSimulator();
    else runBaseCalculoSimulator();
};

window.runRateioSimulator = function() {
    const box = document.getElementById('rat-results-box');
    if (!box) return;

    const criterio = document.getElementById('rat-criterio')?.value || 'area';
    const lblTotal = document.getElementById('lbl-rat-total');
    const lblUnid = document.getElementById('lbl-rat-unidade');
    if (lblTotal) lblTotal.textContent = criterio === 'area' ? 'Área Total do Prédio (m²)' : 'População Total do Prédio';
    if (lblUnid) lblUnid.textContent = criterio === 'area' ? 'Área da Unidade (m²)' : 'População da Unidade';

    const totalPredio = Math.max(1, parseFloat(document.getElementById('rat-total')?.value) || 1);
    const parcelaUnidade = Math.max(0, parseFloat(document.getElementById('rat-unidade')?.value) || 0);
    const kwhTotal = parseFloat(document.getElementById('rat-kwh-total')?.value) || 0;
    const m3Total = parseFloat(document.getElementById('rat-m3-total')?.value) || 0;

    const fator = Math.min(1, parcelaUnidade / totalPredio);
    const fatorPct = (fator * 100).toFixed(1);
    const kwhRateado = Math.round(kwhTotal * fator);
    const m3Rateado = Number((m3Total * fator).toFixed(1));
    const critTexto = criterio === 'area' ? `área ocupada (${parcelaUnidade} de ${totalPredio} m²)` : `população residente (${parcelaUnidade} de ${totalPredio} pessoas)`;

    box.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--border-glass);">
            <span><strong>Fator de Rateio da Unidade:</strong> <strong style="color: var(--accent); font-size: 1rem;">${fatorPct}%</strong></span>
            <span style="background: rgba(52, 152, 219, 0.14); color: #2980b9; padding: 2px 8px; border-radius: 10px; font-size: 0.74rem; font-weight: 700;">Critério auditável p/ Prédio Compartilhado</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin-bottom: 10px;">
            <div style="background: var(--bg-glass); padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-glass);">
                <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">ENERGIA ATRIBUÍDA À UNIDADE</div>
                <div style="font-weight: 700; color: var(--text-main); font-size: 0.96rem;">${kwhRateado.toLocaleString('pt-BR')} kWh/mês</div>
            </div>
            <div style="background: var(--bg-glass); padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-glass);">
                <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">ÁGUA ATRIBUÍDA À UNIDADE</div>
                <div style="font-weight: 700; color: var(--text-main); font-size: 0.96rem;">${m3Rateado.toLocaleString('pt-BR')} m³/mês</div>
            </div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 0.78rem; color: var(--text-muted);">
            <span><strong>Nota de Linha de Base:</strong> Rateio de ${fatorPct}% por ${critTexto}.</span>
            <button class="btn-pls-session btn-pls-session-primary" style="padding: 5px 10px; font-size: 0.76rem;" onclick="applyRateioToFlutuante(${kwhRateado}, ${m3Rateado})">
                Aplicar no Simulador Per Capita →
            </button>
        </div>
    `;
};

window.applyRateioToFlutuante = function(kwhRateado, m3Rateado) {
    const elKwh = document.getElementById('sim-kwh');
    const elM3 = document.getElementById('sim-m3');
    if (elKwh) elKwh.value = kwhRateado;
    if (elM3) elM3.value = m3Rateado;
    switchSimulatorTab('flutuante');
};

window.toggleDesafioChecklist = function(idx) {
    desafiosChecklistState[idx] = !desafiosChecklistState[idx];
    saveChecklistToStorage();
    renderDesafiosChecklist();
};

function renderDesafiosChecklist() {
    const box = document.getElementById('desafios-checklist-box');
    const kpi = document.getElementById('desafios-kpi-progresso');
    if (!box) return;

    const doneCount = desafiosChecklistState.filter(Boolean).length;
    if (kpi) kpi.textContent = `${doneCount} / ${DESAFIOS_CHECKLIST_ITEMS.length}`;

    box.innerHTML = DESAFIOS_CHECKLIST_ITEMS.map((item, idx) => {
        const checked = desafiosChecklistState[idx];
        return `
            <div onclick="toggleDesafioChecklist(${idx})" style="display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 8px; border: 1px solid ${checked ? '#1abc9c' : 'var(--border-glass)'}; background: ${checked ? 'rgba(26, 188, 156, 0.07)' : 'rgba(0,0,0,0.015)'}; cursor: pointer; transition: all 0.2s;">
                <input type="checkbox" ${checked ? 'checked' : ''} onclick="event.stopPropagation(); toggleDesafioChecklist(${idx});" style="width: 16px; height: 16px; accent-color: #16a085; cursor: pointer;">
                <span style="font-size: 0.72rem; font-weight: 800; padding: 2px 6px; border-radius: 6px; background: var(--accent); color: var(--bg-main);">Desafio ${item.ref}</span>
                <span style="font-size: 0.83rem; color: var(--text-main); flex: 1; ${checked ? 'font-weight: 600;' : ''}">${item.texto}</span>
            </div>
        `;
    }).join('');
}

window.exportDesafiosPDF = function() {
    const printWindow = window.open('', '_blank');
    let html = `<html><head><title>Mapeamento de Dificuldades na Elaboração de PLS e Guia de Soluções Práticas</title><style>
        @page { size: portrait; margin: 18mm; }
        body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #2c3e50; line-height: 1.45; font-size: 12px; }
        .header { border-bottom: 2px solid #2c3e50; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 19px; color: #2c3e50; }
        .header p { margin: 2px 0 0 0; font-size: 11px; color: #666; font-weight: bold; }
        .card { border: 1px solid #dcdcdc; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px; page-break-inside: avoid; }
        .card h3 { margin: 0 0 6px 0; font-size: 14px; color: #2c3e50; }
        .prob { background: #fdf2f2; border-left: 3px solid #e74c3c; padding: 8px 10px; margin-bottom: 8px; font-size: 11.5px; }
        .sol { background: #f2fbf9; border-left: 3px solid #16a085; padding: 8px 10px; font-size: 11.5px; }
        ul { margin: 4px 0 0 0; padding-left: 16px; }
    </style></head><body>
    <div class="header">
        <div>
            <h1>Mapeamento de Dificuldades na Elaboração de PLS & Guia de Soluções Práticas</h1>
            <p>Grupo de Pesquisa "Ministério Público da União Verde" – ESMPU (Referência: 12ª e 13ª Entregas)</p>
        </div>
        <div><p>Emitido em: ${new Date().toLocaleDateString('pt-BR')}</p></div>
    </div>`;

    DIAG_DESAFIOS_REL12.forEach(d => {
        html += `<div class="card">
            <h3>Desafio ${d.num}: ${d.titulo}</h3>
            <div class="prob"><strong>Como se manifesta:</strong> ${d.problema}<br><small><em>Fontes: ${d.evidencia}</em></small></div>
            <div class="sol"><strong>Soluções Práticas Recomendadas:</strong><ul>${d.solucoesPraticas.map(s => `<li>${s}</li>`).join('')}</ul>
            <p style="margin:6px 0 0 0;"><strong>Implementação na Ferramenta Digital:</strong> ${d.ferramentaAcao}</p></div>
        </div>`;
    });

    html += `</body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
};

// Carrega no Monte seu PLS o Plano da ESMPU (apenas as 10 ações atuais ou completo com as recomendações para cobrir as 11 lacunas)
window.loadPlsModelESMPU = function(includeRecommendations) {
    const eixos = ['Energia Elétrica', 'Água', 'Resíduos'];
    const actions = [];

    // 10 Ações originais do PLS 2026-2028 da ESMPU (Tabela da página 3 do Relatório 11)
    const baseEsmpu = [
        { eixo: 'Água', nome: 'Adequação/substituição de sistemas/equipamentos visando maior eficiência hidráulica', descricao: '1) Instalar redutor de pressão nas torneiras dos andares mais baixos.\n2) Utilizar irrigador automático nos jardins do térreo.', area: 'Engenharia e Manutenção', period: 'Semestral', baseCalc: 'Total Absoluto', linhaBase: 'Sistemas hidráulicos 2023–2025', meta: '100% dos andares baixos e jardins atendidos', indIds: ['9', '10'] },
        { eixo: 'Resíduos', nome: 'Campanhas educativas e de conscientização sobre redução, separação e destinação adequada de resíduos', descricao: '1) Incentivar o uso de utensílios duráveis (copos, canecas, xícaras) para o público interno obrigatoriamente e para o público externo.\n2) Promover campanhas educativas internas (cartazes, e-mail, eventos) e divulgar orientações sobre resíduos especiais (pilhas, eletrônicos etc.).', area: 'Comunicação Social', period: 'Trimestral', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', linhaBase: 'Consumo de descartáveis 2023–2025', meta: 'Eliminação de copos descartáveis no público interno e 2 campanhas/ano', indIds: ['17', '18', '23'] },
        { eixo: 'Resíduos', nome: 'Ações para redução da geração de resíduos', descricao: '1) Configurar todas as impressoras para impressão frente e verso.\n2) Instruir processo para viabilizar a contratação do Plano de Gerenciamento de Resíduos Sólidos (PGRS).', area: 'Contratos e Serviços Gerais', period: 'Mensal', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', linhaBase: 'Consumo de resmas e impressões 2023–2025', meta: '100% das impressoras configuradas e PGRS contratado', indIds: ['26', '27', '36'] },
        { eixo: 'Energia Elétrica', nome: 'Gestão de contratos e compras sustentáveis com a inclusão de critérios ambientais para aquisição de equipamentos de maior eficiência energética em contratações', descricao: 'Inserir exigência de eficiência energética mínima (Selo Procel / ENCE A) nos termos de referência, sempre que possível.', area: 'Compras e Licitações', period: 'Trimestral', baseCalc: 'Total Absoluto', linhaBase: 'Editais 2023–2025', meta: '100% dos TRs aplicáveis com cláusula de eficiência energética', indIds: ['4', '7'] },
        { eixo: 'Energia Elétrica', nome: 'Adequação/substituição de sistemas/equipamentos visando maior eficiência energética', descricao: '1) Instalar sensor de presença e sistema fotovoltaico na garagem.\n2) Individualizar circuito de iluminação comum para permitir escolha de lâmpadas pontuais.', area: 'Engenharia e Manutenção', period: 'Semestral', baseCalc: 'Por Área Construída (m²)', linhaBase: 'Infraestrutura elétrica predial 2023–2025', meta: '100% da garagem e circuitos comuns adequados', indIds: ['6', '8'] },
        { eixo: 'Energia Elétrica', nome: 'Campanhas de uso racional de energia elétrica', descricao: 'Conscientizar o público interno sobre a necessidade de desligar luminárias, ar-condicionado e computador, sempre que possível.', area: 'Comunicação Social', period: 'Trimestral', baseCalc: 'Per Capita (Pop. Fixa + Flutuante)', linhaBase: 'Consumo kWh per capita 2023–2025', meta: 'Redução de 5% no consumo per capita até 2028', indIds: ['2'] }
    ];

    baseEsmpu.forEach((item, idx) => {
        actions.push({
            id: 'esmpu_base_' + idx + '_' + Date.now(),
            eixo: item.eixo,
            nome: item.nome,
            descricao: item.descricao,
            areaResponsavel: item.area,
            periodicidade: item.period,
            baseCalculo: item.baseCalc,
            linhaBase: item.linhaBase,
            meta: item.meta,
            origem: 'PLS ESMPU 2026–2028',
            indicadores: [...item.indIds]
        });
    });

    if (includeRecommendations) {
        DIAG_GAP_DATA.filter(g => g.esmpuN === 0).forEach((gap, idx) => {
            actions.push({
                id: 'esmpu_rec_' + idx + '_' + Date.now(),
                eixo: gap.eixo,
                nome: gap.acao,
                descricao: gap.sugestaoBruta,
                areaResponsavel: gap.area,
                periodicidade: gap.period,
                baseCalculo: gap.baseCalc,
                linhaBase: 'Diagnóstico 2023–2025 (Marco Zero)',
                meta: 'Implantar e monitorar continuamente no ciclo 2026–2028',
                origem: 'Recomendação Pesquisa (Lacuna)',
                indicadores: [...gap.indIds]
            });
        });
    }

    GlobalState.plsWorkflow = {
        currentStep: 2,
        selectedEixos: eixos,
        actions: actions,
        focalPoints: GlobalState.plsWorkflow.focalPoints || {}
    };
    savePlsToStorage();

    navBtns.forEach(b => { if (b.getAttribute('data-target') === 'screen-monte-pls') b.click(); });
    setPlsStep(2);
    renderGapAnalysisTable();
    renderIndicadores();
};

// ==========================================
// V05: MODO APRESENTAÇÃO EXECUTIVA DA SOLUÇÃO TECNOLÓGICA (14ª ENTREGA)
// ==========================================
const PRESENTATION_MATRIX = [
    {
        num: '1.1',
        cor: '#3498db',
        titulo: 'Diagnóstico e Linha de Base',
        antes: 'Dados dispersos entre áreas e ausência de medição própria em prédios compartilhados.',
        depois: 'Calculadora de Rateio para Prédios Compartilhados + Formulário unificado + campo obrigatório de Linha de Base (2023–2025) auditado na Etapa 4.',
        demoLabel: 'Testar Rateio (1.1)',
        demoAction: 'rateio'
    },
    {
        num: '1.2',
        cor: '#e74c3c',
        titulo: 'Indicadores, Público Flutuante e Metas',
        antes: 'Bases de cálculo divergentes, distorção por público flutuante escolar e Resíduos sem pesagem (kg).',
        depois: '7 novos indicadores gravimétricos (IDs 44–50), Simulador de População Equivalente Ponderada e alerta automático de gravimetria no Validador do PLS.',
        demoLabel: 'Ver Simulador & Gravimetria',
        demoAction: 'flutuante'
    },
    {
        num: '1.3',
        cor: '#e67e22',
        titulo: 'Padronização de Nomenclaturas',
        antes: 'Estruturas heterogêneas (ESMPU, MPF, MPT) dificultando comparações e reuso de boas práticas.',
        depois: 'Arquitetura em Camada Dupla (17 Ações Consolidadas + Ação Bruta local), base higienizada de 257 ações e medidor de cobertura taxonômica em tempo real.',
        demoLabel: 'Abrir Camada Dupla (Etapa 2)',
        demoAction: 'pls-step2'
    },
    {
        num: '1.4',
        cor: '#9b59b6',
        titulo: 'Articulação e Engajamento das Áreas',
        antes: 'Comissão central sem mapa claro de quem executa cada ação e envia cada dado.',
        depois: 'Matriz de Governança e Corresponsabilidade por Área (Etapa 4), cadastro de Pontos Focais setoriais e emissão de Ficha de Coleta em PDF por área.',
        demoLabel: 'Ver Matriz de Governança (Etapa 4)',
        demoAction: 'pls-step4'
    },
    {
        num: '1.5',
        cor: '#16a085',
        titulo: 'Transformar Monitoramento em Rotina',
        antes: 'Acompanhamento previsto no texto do plano, mas difícil de sustentar com séries comparáveis.',
        depois: 'Módulo de Coleta Padronizada integrado ao sustentabilidade.site, série histórica 2023–2026 com taxa de desvio de aterro e exportação pronta para o SEI.',
        demoLabel: 'Abrir Monitoramento',
        demoAction: 'coleta'
    },
    {
        num: '1.6',
        cor: '#2c3e50',
        titulo: 'Ferramenta Aberta e Capacitação',
        antes: 'Dependência de licenças proprietárias (BI pago) e barreira de capacitação das equipes.',
        depois: 'SPA web 100% aberta (zero licença), salvamento automático local, templates PLS ESMPU em 1 clique, Guia Rápido embutido e pacote offline (iniciar_painel.bat).',
        demoLabel: 'Ver Guia & Transferência',
        demoAction: 'guia'
    }
];

function renderPresentationMatrix() {
    const grid = document.getElementById('pres-matrix-grid');
    if (!grid) return;

    grid.innerHTML = PRESENTATION_MATRIX.map(item => `
        <div class="pres-challenge-card" style="border-top: 4px solid ${item.cor};">
            <div>
                <div style="font-size: 0.74rem; font-weight: 800; color: ${item.cor}; text-transform: uppercase; margin-bottom: 4px;">Desafio ${item.num}</div>
                <strong style="display: block; font-size: 0.94rem; color: var(--text-main); margin-bottom: 8px;">${item.titulo}</strong>
                <div style="font-size: 0.79rem; color: var(--text-muted); margin-bottom: 6px; padding-left: 8px; border-left: 2px solid #e74c3c;">
                    <strong style="color: #c0392b;">Antes:</strong> ${item.antes}
                </div>
                <div style="font-size: 0.8rem; color: var(--text-main); padding-left: 8px; border-left: 2px solid #16a085;">
                    <strong style="color: #16a085;">Incorporado (v05):</strong> ${item.depois}
                </div>
            </div>
            <div style="display: flex; justify-content: flex-end; padding-top: 6px; border-top: 1px dashed var(--border-glass);">
                <button class="indicador-col-add-btn" onclick="demoChallengeInApp('${item.demoAction}')" style="padding: 5px 11px; font-size: 0.76rem;">
                    <i data-lucide="play-circle" style="width: 14px;"></i> ${item.demoLabel}
                </button>
            </div>
        </div>
    `).join('');
    lucide.createIcons();
}

window.openPresentationModal = function(tab) {
    const modal = document.getElementById('modal-apresentacao');
    if (!modal) return;
    renderPresentationMatrix();
    switchPresentationTab(tab || 'matriz');
    modal.style.display = 'flex';
    lucide.createIcons();
};

window.closePresentationModal = function() {
    const modal = document.getElementById('modal-apresentacao');
    if (modal) modal.style.display = 'none';
};

window.switchPresentationTab = function(tab) {
    const pMat = document.getElementById('pres-pane-matriz');
    const pGui = document.getElementById('pres-pane-guia');
    const bMat = document.getElementById('btn-pres-tab-matriz');
    const bGui = document.getElementById('btn-pres-tab-guia');
    if (pMat) pMat.style.display = tab === 'matriz' ? 'block' : 'none';
    if (pGui) pGui.style.display = tab === 'guia' ? 'block' : 'none';
    if (bMat) bMat.className = tab === 'matriz' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    if (bGui) bGui.className = tab === 'guia' ? 'btn-pls-session btn-pls-session-primary' : 'btn-pls-session';
    lucide.createIcons();
};

window.demoChallengeInApp = function(action) {
    if (action === 'guia') {
        switchPresentationTab('guia');
        return;
    }
    closePresentationModal();
    if (action === 'rateio') {
        document.querySelector('[data-target="screen-desafios"]')?.click();
        switchSimulatorTab('rateio');
        setTimeout(() => document.getElementById('sim-pane-rateio')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (action === 'flutuante') {
        document.querySelector('[data-target="screen-desafios"]')?.click();
        switchSimulatorTab('flutuante');
        setTimeout(() => document.getElementById('sim-pane-flutuante')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    } else if (action === 'pls-step2') {
        if (GlobalState.plsWorkflow.actions.length === 0) loadPlsModelESMPU(true);
        else {
            document.querySelector('[data-target="screen-monte-pls"]')?.click();
            setPlsStep(2);
        }
    } else if (action === 'pls-step4') {
        if (GlobalState.plsWorkflow.actions.length === 0) loadPlsModelESMPU(true);
        document.querySelector('[data-target="screen-monte-pls"]')?.click();
        setPlsStep(4);
    } else if (action === 'coleta') {
        document.querySelector('[data-target="screen-coleta"]')?.click();
    }
};

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePresentationModal();
});

const modalPresEl = document.getElementById('modal-apresentacao');
if (modalPresEl) {
    modalPresEl.addEventListener('click', (e) => {
        if (e.target === modalPresEl) closePresentationModal();
    });
}

// ==========================================
// MONITORAMENTO & COLETA PADRONIZADA (GRAVIMETRIA E SÉRIE HISTÓRICA)
// ==========================================
function initMonitoringModule() {
    if (!loadMonitoringFromStorage()) {
        loadSampleMonitoringData(true);
    } else {
        renderMonitoringModule();
    }
}

window.loadSampleMonitoringData = function(silent) {
    monitoringRecords = [
        { id: 'm1', periodo: '2023 (Média/Mês)', unidade: 'ESMPU (Linha de Base)', pop: 420, area: 12500, energiaKwh: 41200, energiaSolar: 0, aguaM3: 345, aguaReuso: 0, resReciclavel: 180, resCompostagem: 0, resAterro: 540, areaResp: 'Comissão de Sustentabilidade' },
        { id: 'm2', periodo: '2024 (Média/Mês)', unidade: 'ESMPU (Linha de Base)', pop: 435, area: 12500, energiaKwh: 40100, energiaSolar: 0, aguaM3: 332, aguaReuso: 0, resReciclavel: 210, resCompostagem: 0, resAterro: 510, areaResp: 'Comissão de Sustentabilidade' },
        { id: 'm3', periodo: '2025 (Média/Mês)', unidade: 'ESMPU (Linha de Base)', pop: 440, area: 12500, energiaKwh: 39500, energiaSolar: 1800, aguaM3: 320, aguaReuso: 0, resReciclavel: 260, resCompostagem: 35, resAterro: 455, areaResp: 'Engenharia e Manutenção' },
        { id: 'm4', periodo: '2026-08', unidade: 'ESMPU (Unidade Piloto)', pop: 450, area: 12500, energiaKwh: 38900, energiaSolar: 3900, aguaM3: 315, aguaReuso: 15, resReciclavel: 350, resCompostagem: 80, resAterro: 360, areaResp: 'Contratos e Serviços Gerais' },
        { id: 'm5', periodo: '2026-09', unidade: 'ESMPU (Unidade Piloto)', pop: 455, area: 12500, energiaKwh: 38600, energiaSolar: 4100, aguaM3: 312, aguaReuso: 20, resReciclavel: 390, resCompostagem: 95, resAterro: 315, areaResp: 'Contratos e Serviços Gerais' },
        { id: 'm6', periodo: '2026-10', unidade: 'ESMPU (Unidade Piloto)', pop: 450, area: 12500, energiaKwh: 38200, energiaSolar: 4300, aguaM3: 308, aguaReuso: 25, resReciclavel: 430, resCompostagem: 115, resAterro: 285, areaResp: 'Comissão de Sustentabilidade' }
    ];
    saveMonitoringToStorage();
    renderMonitoringModule();
    if (!silent) alert("Série histórica demonstrativa da ESMPU (Linha de Base 2023–2025 + Monitoramento 2026) carregada!");
};

window.addMonitoringRecord = function() {
    const unidade = document.getElementById('col-unidade').value.trim() || 'ESMPU';
    const periodo = document.getElementById('col-periodo').value.trim() || '2026-11';
    const pop = parseFloat(document.getElementById('col-populacao').value) || 1;
    const area = parseFloat(document.getElementById('col-area').value) || 1;
    const energiaKwh = parseFloat(document.getElementById('col-energia-kwh').value) || 0;
    const energiaSolar = parseFloat(document.getElementById('col-energia-solar').value) || 0;
    const aguaM3 = parseFloat(document.getElementById('col-agua-m3').value) || 0;
    const aguaReuso = parseFloat(document.getElementById('col-agua-reuso').value) || 0;
    const resReciclavel = parseFloat(document.getElementById('col-res-reciclavel').value) || 0;
    const resCompostagem = parseFloat(document.getElementById('col-res-compostagem').value) || 0;
    const resAterro = parseFloat(document.getElementById('col-res-aterro').value) || 0;
    const areaResp = document.getElementById('col-area-resp').value;

    monitoringRecords.push({
        id: 'm_' + Date.now(),
        periodo, unidade, pop, area, energiaKwh, energiaSolar, aguaM3, aguaReuso, resReciclavel, resCompostagem, resAterro, areaResp
    });
    saveMonitoringToStorage();
    renderMonitoringModule();
};

window.removeMonitoringRecord = function(id) {
    monitoringRecords = monitoringRecords.filter(r => r.id !== id);
    saveMonitoringToStorage();
    renderMonitoringModule();
};

function renderMonitoringModule() {
    const tbody = document.getElementById('coleta-records-tbody');
    const countEl = document.getElementById('coleta-records-count');
    if (!tbody) return;

    if (countEl) countEl.textContent = `${monitoringRecords.length} registro(s) na série`;

    tbody.innerHTML = monitoringRecords.map(r => {
        const resTotal = r.resReciclavel + r.resCompostagem + r.resAterro;
        const desvioPct = resTotal > 0 ? (((r.resReciclavel + r.resCompostagem) / resTotal) * 100).toFixed(1) : '0.0';
        const engPerCapita = (r.energiaKwh / (r.pop || 1)).toFixed(1);
        const aguaPerCapita = (r.aguaM3 / (r.pop || 1)).toFixed(2);

        return `
            <tr>
                <td style="font-weight: 700; color: var(--text-main);">${r.periodo}</td>
                <td>${r.unidade}</td>
                <td>${r.energiaKwh.toLocaleString('pt-BR')} kWh <small style="color:var(--text-muted);">(${engPerCapita} kWh/hab)</small></td>
                <td>${r.aguaM3.toLocaleString('pt-BR')} m³ <small style="color:var(--text-muted);">(${aguaPerCapita} m³/hab)</small></td>
                <td style="font-weight: 700;">${resTotal.toLocaleString('pt-BR')} kg</td>
                <td style="color: #16a085; font-weight: 600;">${r.resReciclavel} kg / ${r.resCompostagem} kg</td>
                <td style="color: #e74c3c; font-weight: 600;">${r.resAterro} kg</td>
                <td><span style="background: rgba(26,188,156,0.15); color: #16a085; padding: 3px 8px; border-radius: 10px; font-weight: 700; font-size: 0.78rem;">${desvioPct}%</span></td>
                <td style="font-size: 0.8rem;">${r.areaResp}</td>
                <td style="text-align: center;">
                    <button class="pls-btn-remove" style="margin: 0 auto;" onclick="removeMonitoringRecord('${r.id}')" title="Remover registro">
                        <i data-lucide="trash-2" style="width: 15px; height: 15px;"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    const labels = monitoringRecords.map(r => r.periodo);
    const recData = monitoringRecords.map(r => r.resReciclavel);
    const compData = monitoringRecords.map(r => r.resCompostagem);
    const aterroData = monitoringRecords.map(r => r.resAterro);

    createOrUpdateChart('chart-coleta-gravimetria', 'bar', labels, [
        { label: 'Recicláveis → Cooperativas (kg)', data: recData, backgroundColor: '#1abc9c', stack: 'res' },
        { label: 'Orgânicos → Compostagem (kg)', data: compData, backgroundColor: '#3498db', stack: 'res' },
        { label: 'Rejeitos → Aterro Sanitário (kg)', data: aterroData, backgroundColor: '#e74c3c', stack: 'res' }
    ], 'coletaGravimetria', 'Eixo', {
        scales: {
            x: { stacked: true, ticks: { color: getCssVar('--text-main') }, grid: { display: false } },
            y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Quilogramas (kg)' }, ticks: { color: getCssVar('--text-muted') }, grid: { color: getCssVar('--border-glass') } }
        },
        plugins: {
            legend: { display: true, position: 'bottom', labels: { color: getCssVar('--text-main') } },
            datalabels: { color: '#fff', font: { weight: 'bold', size: 10 } }
        }
    });
    if (charts.coletaGravimetria) { charts.coletaGravimetria.options.plugins.legend.display = true; charts.coletaGravimetria.update(); }
    lucide.createIcons();
}

window.exportMonitoringExcel = function() {
    if (monitoringRecords.length === 0) return alert("Não há registros de monitoramento para exportar.");
    const rows = monitoringRecords.map(r => {
        const resTotal = r.resReciclavel + r.resCompostagem + r.resAterro;
        return {
            'Período': r.periodo,
            'Unidade': r.unidade,
            'População de Referência': r.pop,
            'Área Construída (m²)': r.area,
            'Energia Consumida (kWh)': r.energiaKwh,
            'Energia Per Capita (kWh/pessoa)': Number((r.energiaKwh / (r.pop || 1)).toFixed(2)),
            'Energia por m² (kWh/m²)': Number((r.energiaKwh / (r.area || 1)).toFixed(2)),
            'Geração Fotovoltaica (kWh)': r.energiaSolar,
            'Água Consumida (m³)': r.aguaM3,
            'Água Per Capita (m³/pessoa)': Number((r.aguaM3 / (r.pop || 1)).toFixed(3)),
            'Água Reúso/Pluvial (m³)': r.aguaReuso,
            'Resíduos Recicláveis Cooperativas (kg)': r.resReciclavel,
            'Resíduos Orgânicos Compostagem (kg)': r.resCompostagem,
            'Rejeitos Aterro Sanitário (kg)': r.resAterro,
            'Resíduos Total Gerado (kg)': resTotal,
            'Resíduos Per Capita (kg/pessoa)': Number((resTotal / (r.pop || 1)).toFixed(2)),
            'Taxa de Desvio de Aterro (%)': resTotal > 0 ? Number((((r.resReciclavel + r.resCompostagem) / resTotal) * 100).toFixed(2)) : 0,
            'Área Responsável': r.areaResp
        };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoramento PLS');
    XLSX.writeFile(wb, 'Serie_Monitoramento_Gravimetrico_PLS_ESMPU.xlsx');
};

// Start
loadData();

