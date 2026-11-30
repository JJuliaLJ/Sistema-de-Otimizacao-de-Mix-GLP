import React, { useState, useEffect } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Filler, Legend, } from 'chart.js';
import { Line } from 'react-chartjs-2';
import 'katex/dist/katex.min.css';
import { BlockMath } from 'react-katex';
import { Calculator, TrendingUp, AlertTriangle, CheckCircle2, Download, Upload, Sliders, BookOpen, Database, } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

const API_URL = 'http://127.0.0.1:8000';

const formatarBRL = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);

const formatarInt = (valor) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(valor || 0);

export default function App() {
  const [form, setForm] = useState({
    volume_total: 30000,
    cmv: 84.0,
    preco_direto: 108.0,
    preco_revenda: 100.0,
    despesa_var: 10.0,
    fator_logistico: 0.00025,
    custo_fixo: 191437.5,
    x_atual: 1500,
  });

  const [resultado, setResultado] = useState(null);
  const [historico, setHistorico] = useState([]);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState('decisao');
  const [csvImportado, setCsvImportado] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: parseFloat(value) || 0 }));
  };

  const buscarHistorico = async () => {
    try {
      const resp = await fetch(`${API_URL}/api/historico`);
      if (resp.ok) {
        const data = await resp.json();
        setHistorico(data);
      }
    } catch (err) {
      console.error('Erro ao carregar histórico:', err);
    }
  };

  const calcularOtimizacao = async (e) => {
    if (e) e.preventDefault();
    setErro('');
    setCarregando(true);

    try {
      const resp = await fetch(`${API_URL}/api/otimizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setErro(data.detail || 'Erro de validação nos parâmetros informados.');
        setCarregando(false);
        return;
      }

      setResultado(data);
      buscarHistorico();
    } catch (err) {
      setErro('Não foi possível conectar ao servidor FastAPI (http://127.0.0.1:8000).');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    calcularOtimizacao();
  }, []);

  const exportarCSV = () => {
    if (!historico.length) return;
    const headers = Object.keys(historico[0]).join(',');
    const rows = historico.map((row) => Object.values(row).join(',')).join('\n');
    const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'experimentos_otimizacao_glp.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importarCSV = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const linhas = evt.target.result.split(/\r?\n/).filter(Boolean);
      if (linhas.length < 2) {
        setErro('O arquivo CSV precisa ter um cabeçalho e pelo menos uma linha de dados.');
        return;
      }

      const cabecalho = linhas[0].split(',').map((c) => c.trim());
      const primeiraLinha = linhas[1].split(',').map((v) => v.trim());

      const registro = {};
      cabecalho.forEach((col, idx) => {
        registro[col] = parseFloat(primeiraLinha[idx]);
      });

      const camposObrigatorios = [
        'volume_total',
        'cmv',
        'preco_direto',
        'preco_revenda',
        'despesa_var',
        'fator_logistico',
        'custo_fixo',
        'x_atual',
      ];

      const valido = camposObrigatorios.every((campo) => !Number.isNaN(registro[campo]));

      if (!valido) {
        setErro('CSV inválido. Verifique se as colunas correspondem aos parâmetros do sistema.');
        return;
      }

      const novoForm = {
        volume_total: registro.volume_total,
        cmv: registro.cmv,
        preco_direto: registro.preco_direto,
        preco_revenda: registro.preco_revenda,
        despesa_var: registro.despesa_var,
        fator_logistico: registro.fator_logistico,
        custo_fixo: registro.custo_fixo,
        x_atual: registro.x_atual,
      };

      setForm(novoForm);
      setCsvImportado({ nome: file.name, totalRegistros: linhas.length - 1 });
      setErro('');

      try {
        const resp = await fetch(`${API_URL}/api/otimizar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(novoForm),
        });
        const data = await resp.json();
        if (resp.ok) {
          setResultado(data);
          buscarHistorico();
          setAbaAtiva('decisao');
        } else {
          setErro(data.detail || 'Erro ao otimizar dados importados.');
        }
      } catch {
        setErro('Erro de conexão ao processar o CSV no servidor.');
      }
    };
    reader.readAsText(file);
  };


  const res = resultado?.resultados;
  const eq = resultado?.equacoes_latex;
  const graf = resultado?.grafico;

  const chartData = graf
    ? {
      labels: graf.x,
      datasets: [
        {
          label: 'Curva de Lucro Líquido L(x)',
          data: graf.y,
          borderColor: '#0284c7',
          backgroundColor: 'rgba(2, 132, 199, 0.08)',
          borderWidth: 2.5,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
        },
        {
          label: 'Ponto Ótimo (Máximo)',
          data: [{ x: res.x_otimo, y: res.lucro_maximo }],
          backgroundColor: '#16a34a',
          borderColor: '#ffffff',
          borderWidth: 2,
          pointRadius: 7,
          type: 'scatter',
        },
        {
          label: 'Operação Atual',
          data: [{ x: form.x_atual, y: res.lucro_atual }],
          backgroundColor: '#dc2626',
          borderColor: '#ffffff',
          borderWidth: 2,
          pointRadius: 7,
          type: 'scatter',
        },
      ],
    }
    : null;

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8 } },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${formatarBRL(ctx.parsed.y)}`,
        },
      },
    },
    scales: {
      x: {
        type: 'linear',
        title: { display: true, text: 'Volume Venda Direta ao Consumidor - B2C (unidades)' },
        grid: { color: '#f1f5f9' },
      },
      y: {
        title: { display: true, text: 'Lucro Líquido Mensal (R$)' },
        grid: { color: '#f1f5f9' },
      },
    },
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* navbar superior */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Inteligência de Mix GLP
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Otimização Comercial e Logística entre Venda Direta (B2C) e Revendedores (B2B) • 5 Municípios
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-8 flex-1 space-y-8">
        {/* Erro de Validação */}
        {erro && (
          <div className="bg-red-50 border-l-4 border-red-600 p-4 rounded-r-lg flex items-center gap-3 text-red-800 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{erro}</span>
          </div>
        )}

        {/* forms dos parametros */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-sky-600" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                Parâmetros Operacionais da Distribuidora
              </h2>
            </div>
            <span className="text-xs text-slate-400">Altere os valores e simule o ponto ótimo</span>
          </div>

          <form onSubmit={calcularOtimizacao} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Cota Mensal Total - Q (un)
                </label>
                <input
                  type="number"
                  name="volume_total"
                  value={form.volume_total}
                  onChange={handleChange}
                  step="100"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Venda Direta Atual - x (un)
                </label>
                <input
                  type="number"
                  name="x_atual"
                  value={form.x_atual}
                  onChange={handleChange}
                  step="50"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  CMV Distribuidora (R$/un)
                </label>
                <input
                  type="number"
                  name="cmv"
                  value={form.cmv}
                  onChange={handleChange}
                  step="0.5"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Despesa Variável Base (R$/un)
                </label>
                <input
                  type="number"
                  name="despesa_var"
                  value={form.despesa_var}
                  onChange={handleChange}
                  step="0.5"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Preço Venda Direta B2C (R$)
                </label>
                <input
                  type="number"
                  name="preco_direto"
                  value={form.preco_direto}
                  onChange={handleChange}
                  step="0.5"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Preço Revenda B2B (R$)
                </label>
                <input
                  type="number"
                  name="preco_revenda"
                  value={form.preco_revenda}
                  onChange={handleChange}
                  step="0.5"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Custo Fixo Mensal (R$)
                </label>
                <input
                  type="number"
                  name="custo_fixo"
                  value={form.custo_fixo}
                  onChange={handleChange}
                  step="500"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Penalidade Logística - k (R$/un²)
                </label>
                <input
                  type="number"
                  name="fator_logistico"
                  value={form.fator_logistico}
                  onChange={handleChange}
                  step="0.00001"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={carregando}
                className="inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white font-medium text-sm px-6 py-2.5 rounded-lg transition shadow-sm disabled:opacity-50"
              >
                <Calculator className="w-4 h-4" />
                {carregando ? 'Calculando...' : 'Calcular Solução Ótima'}
              </button>
            </div>
          </form>
        </section>

        {/* resultados / kpis */}
        {res && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Meta Venda Direta (B2C)
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatarInt(res.x_otimo)} un
                </p>
                <p className="text-xs font-medium text-emerald-600 mt-1">
                  {res.percentual_direto_otimo}% da cota mensal
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Meta Revendedores (B2B)
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatarInt(res.y_revenda_otimo)} un
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {(100 - res.percentual_direto_otimo).toFixed(1)}% da cota mensal
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Lucro Líquido Máximo
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatarBRL(res.lucro_maximo)}
                </p>
                <p className="text-xs font-medium text-emerald-600 mt-1">
                  +{formatarBRL(res.diferenca_lucro)} sobre o cenário atual
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Resultado Operação Atual
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatarBRL(res.lucro_atual)}
                </p>
                <p
                  className={`text-xs font-medium mt-1 ${res.lucro_atual > 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                >
                  Ganho marginal hoje: +{formatarBRL(res.sensibilidade.ganho_marginal_hoje_por_un)}/un
                </p>
              </div>
            </section>

            {/* abas */}
            <div className="border-b border-slate-200 flex gap-6">
              <button
                onClick={() => setAbaAtiva('decisao')}
                className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition ${abaAtiva === 'decisao'
                  ? 'border-sky-600 text-sky-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
              >
                <TrendingUp className="w-4 h-4" />
                Recomendações e Análise Gráfica
              </button>

              <button
                onClick={() => setAbaAtiva('matematica')}
                className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition ${abaAtiva === 'matematica'
                  ? 'border-sky-600 text-sky-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
              >
                <BookOpen className="w-4 h-4" />
                Como a Solução foi Escolhida
              </button>

              <button
                onClick={() => setAbaAtiva('dados')}
                className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition ${abaAtiva === 'dados'
                  ? 'border-sky-600 text-sky-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
              >
                <Database className="w-4 h-4" />
                Histórico e Exportação CSV
              </button>
            </div>

            {/* aba 1: Recomendações e Análise Gráfica */}
            {abaAtiva === 'decisao' && (
              <div className="space-y-6">
                {(() => {
                  const deltaUn = res.x_otimo - form.x_atual;
                  if (res.lucro_maximo <= 0) {
                    return (
                      <div className="bg-red-50 border border-red-200 border-l-4 border-l-red-600 rounded-xl p-5">
                        <h3 className="text-base font-bold text-red-900">
                          Alerta de Inviabilidade Estrutural
                        </h3>
                        <p className="text-sm text-red-800 mt-1">
                          Mesmo no ponto ótimo ({formatarInt(res.x_otimo)} un B2C), a operação registra
                          prejuízo de <strong>{formatarBRL(res.lucro_maximo)}/mês</strong>. Recomenda-se
                          renegociar o CMV junto à distribuidora ou reestruturar os custos fixos antes de
                          expandir o volume.
                        </p>
                      </div>
                    );
                  }
                  if (Math.abs(deltaUn) < 50) {
                    return (
                      <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 rounded-xl p-5">
                        <h3 className="text-base font-bold text-emerald-900">
                          Operação em Equilíbrio Ótimo
                        </h3>
                        <p className="text-sm text-emerald-800 mt-1">
                          O mix atual ({formatarInt(form.x_atual)} un B2C) já opera na faixa de máxima
                          eficiência matemática. Mantenha a alocação atual para preservar o lucro de{' '}
                          <strong>{formatarBRL(res.lucro_maximo)}/mês</strong>.
                        </p>
                      </div>
                    );
                  }
                  if (deltaUn > 0) {
                    return (
                      <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 rounded-xl p-5 flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-base font-bold text-emerald-900">
                            Recomendação Principal: Expandir Canal de Venda Direta (B2C)
                          </h3>
                          <p className="text-sm text-emerald-800 mt-1">
                            Migre <strong>{formatarInt(deltaUn)} botijões/mês</strong> das revendas para
                            venda direta ao consumidor final (atingindo{' '}                            <strong>{res.percentual_direto_otimo}%</strong> da cota) para elevar o lucro
                            líquido em <strong>+{formatarBRL(res.diferenca_lucro)}/mês</strong> (impacto
                            acumulado de <strong>+{formatarBRL(res.diferenca_lucro * 12)}/ano</strong>).
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-600 rounded-xl p-5">
                      <h3 className="text-base font-bold text-amber-900">
                        Recomendação Principal: Reduzir Exposição Logística no B2C
                      </h3>
                      <p className="text-sm text-amber-800 mt-1">
                        Reduza a venda direta em <strong>{formatarInt(Math.abs(deltaUn))} botijões/mês</strong>,
                        redirecionando esse volume para revendedores parceiros (B2B), para recuperar{' '}
                        <strong>+{formatarBRL(res.diferenca_lucro)}/mês</strong>.
                      </p>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sky-600 p-5 shadow-sm">
                    <h4 className="font-semibold text-slate-900 text-sm mb-2">
                      1. Transição Gradual de Carteira
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      No patamar atual, cada unidade migrada para venda direta gera{' '}
                      <strong className="text-slate-900">
                        {formatarBRL(res.sensibilidade.ganho_marginal_hoje_por_un)}
                      </strong>{' '}
                      de lucro marginal imediato. Priorize municípios mais próximos da base para capturar
                      essa margem sem elevar o frete.
                    </p>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sky-600 p-5 shadow-sm">
                    <h4 className="font-semibold text-slate-900 text-sm mb-2">
                      2. Manutenção do Giro B2B
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Mantenha{' '}
                      <strong className="text-slate-900">
                        {formatarInt(res.y_revenda_otimo)} botijões/mês
                      </strong>{' '}
                      ({(100 - res.percentual_direto_otimo).toFixed(1)}%) destinados aos revendedores. Esse
                      volume garante a cota de{' '}
                      <strong className="text-slate-900">{formatarInt(form.volume_total)} un</strong> e
                      preserva o CMV em <strong className="text-slate-900">{formatarBRL(form.cmv)}</strong>.
                    </p>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sky-600 p-5 shadow-sm">
                    <h4 className="font-semibold text-slate-900 text-sm mb-2">
                      3. Sensibilidade à Cota da Distribuidora
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Um acréscimo de +1.000 unidades na cota (mantendo o CMV atual) gera impacto máximo de{' '}
                      <strong className="text-slate-900">
                        +{formatarBRL(res.sensibilidade.impacto_mais_1000_cota)}/mês
                      </strong>
                      . Utilize esse valor como piso para negociar descontos adicionais.
                    </p>
                  </div>
                </div>

                {/* grafico */}
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                  <h3 className="text-base font-semibold text-slate-900 mb-4">
                    Curva de Lucro Líquido L(x) por Volume de Venda Direta
                  </h3>
                  <div className="h-96">
                    {chartData && <Line data={chartData} options={chartOptions} />}
                  </div>
                </div>
              </div>
            )}

            {/* aba 2: Como a Solução foi Escolhida */}
            {abaAtiva === 'matematica' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Formulação Simbólica
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Expressões derivadas analiticamente a partir dos parâmetros informados.
                    </p>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      1. Função Objetivo (Lucro Mensal)
                    </span>
                    <div className="mt-2 overflow-x-auto">
                      <BlockMath math={eq.funcao_objetivo} />
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      2. Primeira Derivada (Ponto Crítico)
                    </span>
                    <div className="mt-2 overflow-x-auto">
                      <BlockMath
                        math={`${eq.primeira_derivada} = 0 \\implies x^* = ${res.x_critico_teorico}`}
                      />
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      3. Segunda Derivada (Teste de Concavidade)
                    </span>
                    <div className="mt-2 overflow-x-auto">
                      <BlockMath math={eq.segunda_derivada} />
                    </div>
                    <p className="text-xs font-medium text-emerald-700 mt-2">{res.classificacao}</p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                  <h3 className="text-base font-bold text-slate-900 mb-4">
                    Como a Solução foi Escolhida (Justificativa Matemática)
                  </h3>
                  <ol className="space-y-4 text-sm text-slate-600 list-decimal list-inside leading-relaxed">
                    <li>
                      <strong className="text-slate-900">Modelagem do Trade-off:</strong> Cada botijão
                      vendido diretamente ao consumidor gera{' '}
                      <strong className="text-slate-900">
                        {formatarBRL(form.preco_direto - form.preco_revenda)}
                      </strong>{' '}
                      a mais de margem líquida em relação à revenda, porém eleva o custo logístico
                      fracionado nos 5 municípios proporcionalmente a <em>k · x²</em>.
                    </li>
                    <li>
                      <strong className="text-slate-900">Localização do Ponto Crítico:</strong> Igualando
                      a primeira derivada a zero (<em>L&apos;(x) = 0</em>), encontra-se exatamente o ponto onde
                      o ganho marginal de margem se iguala ao custo logístico adicional:{' '}
                      <strong className="text-slate-900">
                        x* = {formatarInt(res.x_critico_teorico)} unidades
                      </strong>
                      .
                    </li>
                    <li>
                      <strong className="text-slate-900">Classificação de Máximo Global:</strong> Como a
                      segunda derivada é estritamente negativa (
                      <strong className="text-slate-900">
                        L&apos;&apos;(x) = {res.valor_segunda_derivada} &lt; 0
                      </strong>
                      ), a parábola possui concavidade voltada para baixo, garantindo que o ponto
                      encontrado maximiza o lucro.
                    </li>
                    <li>
                      <strong className="text-slate-900">Avaliação de Domínio:</strong> {res.nota_dominio}
                    </li>
                    <li>
                      <strong className="text-slate-900">Zonas de Equilíbrio (Lucro Zero):</strong> Raízes
                      reais identificadas em{' '}
                      <strong className="text-slate-900">
                        {res.raizes_equilibrio.length
                          ? res.raizes_equilibrio.map((r) => `${formatarInt(r)} un`).join(' e ')
                          : 'nenhum ponto real'}
                      </strong>
                      . Operar 100% em revenda (x = 0) resultaria em{' '}
                      <strong className="text-slate-900">{formatarBRL(res.lucro_100_revenda)}</strong>.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {/* aba 3: Histórico e Exportação CSV */}
            {abaAtiva === 'dados' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Exportar Histórico de Experimentos
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Baixe os registros persistidos no banco SQLite em formato CSV.
                      </p>
                    </div>
                    <button
                      onClick={exportarCSV}
                      className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-4 py-2.5 rounded-lg transition"
                    >
                      <Download className="w-4 h-4" />
                      Exportar CSV
                    </button>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Importar Cenário de Teste
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        {csvImportado
                          ? `Carregado: ${csvImportado.nome} (${csvImportado.totalRegistros} registros)`
                          : 'Carregue um arquivo .CSV externo para conferência.'}
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-medium px-4 py-2.5 rounded-lg cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      Selecionar CSV
                      <input type="file" accept=".csv" onChange={importarCSV} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Simulações Recentes
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                          <th className="py-3 px-4">Data / Hora</th>
                          <th className="py-3 px-4">Cota (Q)</th>
                          <th className="py-3 px-4">CMV</th>
                          <th className="py-3 px-4">Preços (B2C / B2B)</th>
                          <th className="py-3 px-4">Cenário Atual</th>
                          <th className="py-3 px-4">Solução Ótima</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {historico.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono">{item.data_hora}</td>
                            <td className="py-3 px-4">{formatarInt(item.volume_total)} un</td>
                            <td className="py-3 px-4">{formatarBRL(item.cmv)}</td>
                            <td className="py-3 px-4">
                              {formatarBRL(item.preco_direto)} / {formatarBRL(item.preco_revenda)}
                            </td>
                            <td className="py-3 px-4">
                              {formatarInt(item.x_atual)} un →{' '}
                              <strong>{formatarBRL(item.lucro_atual)}</strong>
                            </td>
                            <td className="py-3 px-4 text-emerald-700">
                              {formatarInt(item.x_otimo)} un →{' '}
                              <strong>{formatarBRL(item.lucro_maximo)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}




