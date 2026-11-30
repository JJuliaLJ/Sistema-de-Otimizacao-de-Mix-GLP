import sympy as sp
import logging
import sqlite3
from datetime import datetime
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

logging.basicConfig(
    filename="sistema_otimizacao.log",
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)

app = FastAPI(title="Sistema de Otimização de Mix GLP")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = "simulacoes_glp.db"


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS simulacoes(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            data_hora TEXT, 
            volume_total REAL,
            cmv REAL,
            preco_direto REAL,
            preco_revenda REAL,
            despesa_var REAL,
            fator_logistico REAL,
            custo_fixo REAL,
            x_atual REAL,
            lucro_atual REAL,
            x_otimo REAL,
            lucro_maximo REAL,
            classificacao TEXT 
        )
    """)
    conn.commit()
    conn.close()


init_db()


class ParametrosEntrada(BaseModel):
    volume_total: float = Field(..., gt=0, description="Cota Mensal Total (Q)")
    cmv: float = Field(..., gt=0, description="Custo de Mercadoria Vendida (R$)")
    preco_direto: float = Field(..., gt=0, description="Preço Venda Direta B2C (R$)")
    preco_revenda: float = Field(..., gt=0, description="Preço Revenda B2B (R$)")
    despesa_var: float = Field(..., ge=0, description="Despesa Operacional Unitária (R$)")
    fator_logistico: float = Field(..., gt=0, description="Penalidade logística k (R$/un²)")
    custo_fixo: float = Field(..., ge=0, description="Custo Fixo Mensal (R$)")
    x_atual: float = Field(..., ge=0, description="Volume Atual de Venda Direta (UN)")


@app.get("/")
def status_api():
    return {
        "status": "online",
        "servico": "API de Otimização de Mix GLP (SymPy)",
        "documentacao": "/docs",
    }


@app.post("/api/otimizar")
def otimizar_mix(dados: ParametrosEntrada):
    try:
        if dados.x_atual > dados.volume_total:
            raise HTTPException(
                status_code=422,
                detail="O volume atual de venda direta (x_atual) não pode ser maior que o volume total (Q)."
            )

        margem_liq_direto = (dados.preco_direto - dados.cmv) - dados.despesa_var
        margem_liq_revenda = (dados.preco_revenda - dados.cmv) - dados.despesa_var

        x = sp.Symbol('x', real=True)
        Q = dados.volume_total
        k = dados.fator_logistico
        Cf = dados.custo_fixo

        L_expr = sp.expand(margem_liq_direto * x + margem_liq_revenda * (Q - x) - k * x**2 - Cf)

        L_primeira = sp.diff(L_expr, x)
        L_segunda = sp.diff(L_primeira, x)

        pontos_criticos = sp.solve(L_primeira, x)
        if not pontos_criticos:
            raise HTTPException(
                status_code=422,
                detail="Não foi possível determinar um ponto crítico com os parâmetros informados."
            )
        x_critico = float(pontos_criticos[0])

        val_segunda_derivada = float(L_segunda.subs(x, x_critico))
        if val_segunda_derivada < 0:
            classificacao = "Máximo Local/Global (L''(x) < 0 - Concavidade para baixo)"
        elif val_segunda_derivada > 0:
            classificacao = "Mínimo Local/Global (L''(x) > 0 - Concavidade para cima)"
        else:
            classificacao = "Ponto de Inflexão (Teste inconclusivo)"

        if x_critico < 0:
            x_otimo = 0.0
            nota_dominio = "Ponto crítico teórico < 0; ótimo ajustado para a fronteira x = 0."
        elif x_critico > Q:
            x_otimo = float(Q)
            nota_dominio = f"Ponto crítico teórico ({x_critico:.0f}) > Q; ótimo ajustado para 100% venda direta."
        else:
            x_otimo = x_critico
            nota_dominio = "Ponto crítico interior ao domínio [0, Q]."

        lucro_func = sp.lambdify(x, L_expr, "math")
        derivada_func = sp.lambdify(x, L_primeira, "math")

        lucro_maximo = float(lucro_func(x_otimo))
        lucro_atual = float(lucro_func(dados.x_atual))
        lucro_zero_b2c = float(lucro_func(0))
        lucro_cem_b2c = float(lucro_func(Q))
        ganho_marginal_atual = float(derivada_func(dados.x_atual))

        raizes_simbolicas = sp.solve(L_expr, x)
        raizes_reais = sorted([float(r.evalf()) for r in raizes_simbolicas if r.is_real])

        L_sens = sp.expand(margem_liq_direto * x + margem_liq_revenda * ((Q + 1000) - x) - k * x**2 - Cf)
        lucro_sens = float(sp.lambdify(x, L_sens, "math")(min(x_otimo, Q + 1000)))
        impacto_cota_1000 = lucro_sens - lucro_maximo

        passo = Q / 50
        curva_x = [round(i * passo, 2) for i in range(51)]
        curva_y = [round(float(lucro_func(val)), 2) for val in curva_x]

        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO simulacoes(
                data_hora, volume_total, cmv, preco_direto, preco_revenda,
                despesa_var, fator_logistico, custo_fixo, x_atual, lucro_atual,
                x_otimo, lucro_maximo, classificacao
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            dados.volume_total, dados.cmv, dados.preco_direto, dados.preco_revenda,
            dados.despesa_var, dados.fator_logistico, dados.custo_fixo,
            dados.x_atual, round(lucro_atual, 2), round(x_otimo, 2),
            round(lucro_maximo, 2), classificacao
        ))
        conn.commit()
        conn.close()

        logging.info(f"Otimização concluída | Q={Q} | x_otimo={x_otimo:.2f} | L_max={lucro_maximo:.2f}")

        return {
            "equacoes_latex": {
                "funcao_objetivo": f"L(x) = {sp.latex(L_expr)}",
                "primeira_derivada": f"L'(x) = {sp.latex(L_primeira)}",
                "segunda_derivada": f"L''(x) = {sp.latex(L_segunda)}"
            },
            "resultados": {
                "x_critico_teorico": round(x_critico, 2),
                "x_otimo": round(x_otimo, 2),
                "y_revenda_otimo": round(Q - x_otimo, 2),
                "percentual_direto_otimo": round((x_otimo / Q) * 100, 1),
                "lucro_maximo": round(lucro_maximo, 2),
                "lucro_atual": round(lucro_atual, 2),
                "diferenca_lucro": round(lucro_maximo - lucro_atual, 2),
                "lucro_100_revenda": round(lucro_zero_b2c, 2),
                "lucro_100_direta": round(lucro_cem_b2c, 2),
                "valor_segunda_derivada": val_segunda_derivada,
                "classificacao": classificacao,
                "nota_dominio": nota_dominio,
                "raizes_equilibrio": [round(r, 2) for r in raizes_reais],
                "sensibilidade": {
                    "ganho_marginal_hoje_por_un": round(ganho_marginal_atual, 2),
                    "impacto_mais_1000_cota": round(impacto_cota_1000, 2)
                }
            },
            "grafico": {
                "x": curva_x,
                "y": curva_y
            }
        }

    except HTTPException as he:
        logging.warning(f"Erro de validação: {he.detail}")
        raise he
    except Exception as e:
        logging.error(f"Erro interno no cálculo SymPy: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Erro interno no processamento: {str(e)}")


@app.get("/api/historico")
def listar_historico():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM simulacoes ORDER BY id DESC LIMIT 10")
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows
