import { createElement } from "react";

import { renderToBuffer } from "@react-pdf/renderer";

import {
  OrcamentoPdf,
  type FormaOpcao,
  type TipoPdf,
} from "@/components/pdf/orcamento-pdf";
import {
  gerarPdfGestao,
  type OrcGestaoCondominio,
} from "@/app/(app)/orcamentos/[id]/pdf/gestao";
import { gerarPdfTssLight } from "@/app/(app)/orcamentos/[id]/pdf/tss";
import { gerarPdfIndividualizacaoGas } from "@/app/(app)/orcamentos/[id]/pdf/individualizacao-gas";
import { gerarPdfIndividualizacaoAguaSemTec } from "@/app/(app)/orcamentos/[id]/pdf/individualizacao-agua-sem-tec";
import { requireUsuario } from "@/lib/auth";
import { dataPorExtenso } from "@/lib/data-extenso";
import {
  modoParcelamento,
  parcelasOrigemPreco,
  parseFormasVisiveis,
} from "@/lib/formas-pagamento";
import { isGestaoMensal } from "@/lib/modelos-proposta";
import { round2 } from "@/lib/orcamento-calc";
import { fraseHidrometros } from "@/lib/orcamento-especificacoes";
import { assetDataUri } from "@/lib/pdf-assets";
import {
  precosCongeladosPorForma,
  precosVigentesPorForma,
} from "@/lib/orcamento-precos";
import { textoParcelamento } from "@/lib/pagamento";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRAZO_PADRAO =
  "a) O sistema será implantado em 45 (quarenta e cinco) dias úteis, de acordo com cronograma a ser desenvolvido de forma conjunta com o condomínio.";

const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });


function descricaoPontos(
  itens: { item_id: string; quantidade: number }[],
  pontoIds: Set<string>,
  hidraId: string | null,
  incluirTss: boolean,
): string {
  const pontos = itens.reduce(
    (a, ci) => (pontoIds.has(ci.item_id) ? a + ci.quantidade : a),
    0,
  );
  const hidras = hidraId
    ? itens.reduce(
        (a, ci) => (ci.item_id === hidraId ? a + ci.quantidade : a),
        0,
      )
    : 0;
  const partes: string[] = [];
  partes.push(
    `${String(pontos).padStart(2, "0")} ${pontos === 1 ? "Hidrômetro" : "Hidrômetros"}${incluirTss ? " + Tss" : ""}`,
  );
  if (hidras > 0) {
    partes.push(
      `${String(hidras).padStart(2, "0")} ${hidras === 1 ? "Válvula Hidra" : "Válvulas Hidra"}`,
    );
  }
  return partes.join(" + ");
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await requireUsuario();
  const { id } = await params;
  return gerarPdfDoOrcamento(await createClient(), id);
}

type DbClient = Awaited<ReturnType<typeof createClient>>;

/** Gera o PDF de um orçamento (branch por tipo). Usado pela rota autenticada
 *  e pela rota pública /publico/orcamento/[token]. */
export async function gerarPdfDoOrcamento(
  supabase: DbClient,
  id: string,
): Promise<Response> {
  const { data: orc } = await supabase
    .from("orcamentos")
    .select(
      "id, numero, data_orcamento, tipo_proposta, cenario_agua, incluir_tss, qtd_tss, formas_pagamento_visiveis, parcelas_custom, qtd_equipamentos, tss_opcoes, medidor_gas, prazo, condominios(nome, endereco, cidade, uf, administradora, agua_preparado, parcelamento_especial, parcelamento_especial_modo), templates_texto(sec_individualizacao_agua, sec_analise_agua_preparado, sec_analise_agua_nao_preparado, sec_analise_agua_caixa_acoplada, sec_objetivo, sec_procedimento_tecnico, sec_intervencao, sec_intervencao_agua_nao_preparado, sec_tramites_administrativos, sec_gerenciamento_mensal, sec_garantia)",
    )
    .eq("id", id)
    .single();
  if (!orc) return new Response("Orçamento não encontrado.", { status: 404 });
  const qtdTss = Math.max(1, Math.trunc(orc.qtd_tss ?? 1));

  if (isGestaoMensal(orc.tipo_proposta)) {
    return gerarPdfGestao(supabase, id, {
      numero: orc.numero,
      data_orcamento: orc.data_orcamento,
      tipo_proposta: orc.tipo_proposta,
      condominios: orc.condominios as OrcGestaoCondominio,
    });
  }
  if (orc.tipo_proposta === "tss_light") {
    return gerarPdfTssLight(supabase, {
      numero: orc.numero,
      data_orcamento: orc.data_orcamento,
      prazo: orc.prazo,
      qtd_equipamentos: orc.qtd_equipamentos,
      tss_opcoes: orc.tss_opcoes,
      formas_pagamento_visiveis: orc.formas_pagamento_visiveis,
      parcelas_custom: orc.parcelas_custom,
      condominios: orc.condominios as OrcGestaoCondominio,
    });
  }
  if (orc.tipo_proposta === "individualizacao_agua_sem_tecnologia") {
    return gerarPdfIndividualizacaoAguaSemTec(supabase, id, {
      numero: orc.numero,
      data_orcamento: orc.data_orcamento,
      prazo: orc.prazo,
      tss_opcoes: orc.tss_opcoes,
      formas_pagamento_visiveis: orc.formas_pagamento_visiveis,
      parcelas_custom: orc.parcelas_custom,
      condominios: orc.condominios as OrcGestaoCondominio,
    });
  }
  if (orc.tipo_proposta === "individualizacao_gas") {
    return gerarPdfIndividualizacaoGas(supabase, id, {
      numero: orc.numero,
      data_orcamento: orc.data_orcamento,
      prazo: orc.prazo,
      tss_opcoes: orc.tss_opcoes,
      medidor_gas: orc.medidor_gas,
      incluir_tss: orc.incluir_tss,
      qtd_tss: orc.qtd_tss,
      formas_pagamento_visiveis: orc.formas_pagamento_visiveis,
      parcelas_custom: orc.parcelas_custom,
      condominios: orc.condominios as OrcGestaoCondominio,
    });
  }
  if (orc.tipo_proposta !== "completa") {
    return new Response(
      "O PDF deste tipo de proposta ainda não está disponível.",
      { status: 400 },
    );
  }

  const [{ data: tiposRaw }, { data: itens }, { data: gm }, { data: formas }] =
    await Promise.all([
      supabase
        .from("tipos_apartamento")
        .select(
          "nome, unidades, ordem, tipo_apartamento_itens(item_id, quantidade, ordem)",
        )
        .eq("orcamento_id", id)
        .order("ordem"),
      supabase.from("itens_precificaveis").select("id, slug, unidade, is_tss"),
      supabase
        .from("gerenciamento_mensal")
        .select("valor_por_hidrometro")
        .eq("orcamento_id", id)
        .maybeSingle(),
      supabase
        .from("formas_pagamento")
        .select("id, nome, num_parcelas, ordem, ativo, usa_preco_de_forma_id")
        .eq("ativo", true)
        .order("ordem"),
    ]);

  const tipos = (tiposRaw ?? []).map((t) => ({
    nome: t.nome,
    unidades: t.unidades,
    itens: (
      (t.tipo_apartamento_itens as {
        item_id: string;
        quantidade: number;
      }[]) ?? []
    ).map((ci) => ({ item_id: ci.item_id, quantidade: ci.quantidade })),
  }));

  if (tipos.length === 0) {
    return new Response(
      "Monte o orçamento (adicione tipos de apartamento e salve) antes de gerar o PDF.",
      { status: 400 },
    );
  }

  const catalogo = itens ?? [];
  const tssItem = catalogo.find((i) => i.is_tss) ?? null;
  const hidra = catalogo.find((i) => i.slug === "hidra") ?? null;
  const caixa = catalogo.find((i) => i.slug === "caixa_acoplada") ?? null;
  const pontoIds = new Set(
    catalogo.filter((i) => i.unidade === "ponto").map((i) => i.id),
  );

  const totalUnidades = tipos.reduce((a, t) => a + t.unidades, 0);
  const itemIds = catalogo.map((i) => i.id);

  const todasFormas = formas ?? [];
  const formasProprias = todasFormas.filter((f) => !f.usa_preco_de_forma_id);
  const [congPorForma, vigPorForma] = await Promise.all([
    precosCongeladosPorForma(supabase, id),
    precosVigentesPorForma(
      supabase,
      formasProprias.map((f) => f.id),
      itemIds,
      orc.data_orcamento,
    ),
  ]);

  // preço unitário por (forma própria -> item): congelado > vigente na data > 0
  const precoPorForma = new Map<string, Map<string, number>>();
  for (const f of formasProprias) {
    const cong = congPorForma.get(f.id) ?? new Map();
    const vig = vigPorForma.get(f.id) ?? new Map();
    const mapa = new Map<string, number>();
    for (const itemId of itemIds) {
      mapa.set(itemId, cong.get(itemId)?.valor ?? vig.get(itemId)?.valor ?? 0);
    }
    precoPorForma.set(f.id, mapa);
  }

  const forma12x = formasProprias.find((f) => f.num_parcelas === 12);
  const precos12x =
    (forma12x && precoPorForma.get(forma12x.id)) ?? new Map<string, number>();

  // formas exibidas no PDF: as próprias MARCADAS no cabeçalho + as extras
  // (parcelas_custom), que usam os preços de 12x
  const visiveis = parseFormasVisiveis(orc.formas_pagamento_visiveis);
  const modoParc = modoParcelamento(
    orc.condominios as {
      parcelamento_especial?: boolean | null;
      parcelamento_especial_modo?: string | null;
    } | null,
  );
  const formaPorParcelas = new Map(
    formasProprias.map((f) => [f.num_parcelas, f]),
  );
  type FormaRender = {
    nome: string;
    numParcelas: number;
    precos: Map<string, number>;
  };
  const formasRender: FormaRender[] = [
    ...formasProprias
      .filter((f) => visiveis.includes(f.num_parcelas))
      .map((f) => {
        // parcelamento especial: usa a coluna de preço de uma faixa abaixo
        const origem = parcelasOrigemPreco(f.num_parcelas, modoParc);
        const fPreco = formaPorParcelas.get(origem) ?? f;
        return {
          nome: f.nome,
          numParcelas: f.num_parcelas,
          precos: precoPorForma.get(fPreco.id) ?? new Map<string, number>(),
        };
      }),
    ...(orc.parcelas_custom ?? []).map((n) => {
      // extras (24x, 36x…): no modo "longo" também deslocam a coluna de preço
      const fOrigem = formaPorParcelas.get(parcelasOrigemPreco(n, modoParc));
      return {
        nome: `${n}x`,
        numParcelas: n,
        precos: (fOrigem && precoPorForma.get(fOrigem.id)) ?? precos12x,
      };
    }),
  ];

  const tiposPdf: TipoPdf[] = tipos.map((t) => {
    const qtdCaixa = caixa
      ? t.itens.reduce(
          (a, ci) => (ci.item_id === caixa.id ? a + ci.quantidade : a),
          0,
        )
      : 0;
    const qtdHidra = hidra
      ? t.itens.reduce(
          (a, ci) => (ci.item_id === hidra.id ? a + ci.quantidade : a),
          0,
        )
      : 0;
    const temCaixaEHidra = qtdCaixa > 0 && qtdHidra > 0;

    const opcoes: FormaOpcao[] = formasRender.map((f) => {
      const somaItens = t.itens.reduce((acc, ci) => {
        if (tssItem && ci.item_id === tssItem.id) return acc;
        return acc + ci.quantidade * (f.precos.get(ci.item_id) ?? 0);
      }, 0);
      const tssVal =
        orc.incluir_tss && tssItem ? (f.precos.get(tssItem.id) ?? 0) : 0;
      const rateio =
        totalUnidades > 0 ? (tssVal * qtdTss) / totalUnidades : 0;
      const valorPorApartamento = round2(somaItens + rateio);

      const nota =
        temCaixaEHidra && caixa && hidra
          ? `Considerar os valores de ${brl(f.precos.get(caixa.id) ?? 0)} por hidrômetro e ${brl(f.precos.get(hidra.id) ?? 0)} para cada troca de válvula hidra para caixa acoplada cor branca.`
          : null;

      return {
        formaNome: f.nome,
        valorPorApartamento,
        textoPagamento: textoParcelamento(valorPorApartamento, f.numParcelas),
        nota,
      };
    });
    return {
      nome: t.nome,
      descricaoPontos: descricaoPontos(
        t.itens,
        pontoIds,
        hidra?.id ?? null,
        orc.incluir_tss,
      ),
      opcoes,
    };
  });

  const cond = orc.condominios as {
    nome: string;
    endereco: string | null;
    cidade: string | null;
    uf: string | null;
    administradora: string | null;
    agua_preparado: boolean | null;
  } | null;
  const tpl = orc.templates_texto as Record<string, string | null> | null;

  // Cenário "caixa acoplada" (sem hidra): escopo igual ao do prédio PREPARADO
  // (intervenção curta, sem retrofit nem fotos — modelo Ed. Queluz); só a
  // análise técnica da Seção 1 é própria.
  const caixaAcoplada = orc.cenario_agua === "caixa_acoplada";

  // {analise_tecnica} na seção 1 -> texto de "preparado", "não preparado" ou
  // "caixa acoplada"
  const analiseAgua = caixaAcoplada
    ? tpl?.sec_analise_agua_caixa_acoplada
    : cond?.agua_preparado
      ? tpl?.sec_analise_agua_preparado
      : tpl?.sec_analise_agua_nao_preparado;
  let individualizacaoTexto = tpl?.sec_individualizacao_agua ?? "";
  if (individualizacaoTexto.includes("{analise_tecnica}")) {
    individualizacaoTexto = individualizacaoTexto.replace(
      /\{analise_tecnica\}/g,
      analiseAgua ?? "",
    );
  } else if (analiseAgua) {
    individualizacaoTexto = `${analiseAgua}\n\n${individualizacaoTexto}`;
  }

  // {hidrometros} na seção INTERVENÇÃO -> "<qtd> hidrômetros de <bitola>"
  const totalHidrometros = tipos.reduce((acc, t) => {
    const pontos = t.itens.reduce(
      (a, ci) => (pontoIds.has(ci.item_id) ? a + ci.quantidade : a),
      0,
    );
    return acc + t.unidades * pontos;
  }, 0);
  const slugsNaComposicao = new Set<string>();
  for (const t of tipos) {
    for (const ci of t.itens) {
      const it = catalogo.find((x) => x.id === ci.item_id);
      if (it) slugsNaComposicao.add(it.slug);
    }
  }
  // Não preparado (retrofit) tem uma seção INTERVENÇÃO própria, com fotos
  // interligadas por marcadores. Preparado E "caixa acoplada" usam a
  // sec_intervencao curta ({hidrometros}).
  const intervencaoNaoPrep = tpl?.sec_intervencao_agua_nao_preparado?.trim();
  const usarRetrofit =
    !caixaAcoplada && !cond?.agua_preparado && !!intervencaoNaoPrep;
  const intervencaoTexto = usarRetrofit
    ? (intervencaoNaoPrep as string)
    : (tpl?.sec_intervencao ?? "").replace(
        /\{hidrometros\}/g,
        fraseHidrometros(totalHidrometros, slugsNaComposicao),
      );

  const enderecoLinha = [
    cond?.endereco,
    cond?.cidade && cond?.uf ? `${cond.cidade}/${cond.uf}` : cond?.cidade,
  ]
    .filter(Boolean)
    .join(" - ");

  const [
    aHeader,
    aFooter,
    aWatermark,
    aFotoInterv,
    aFotoGer,
    aTechem,
    aRetroAntesDepois,
    aRetroRevestimento,
    aRetroCaixaAberta,
    aRetroCaixaFechada,
    aComoFunciona,
  ] = await Promise.all([
    assetDataUri("timbre-header.png"),
    assetDataUri("timbre-footer.png"),
    assetDataUri("timbre-watermark.png"),
    assetDataUri("foto-intervencao.png"),
    assetDataUri("foto-gerenciamento.png"),
    assetDataUri("logo-techem.png"),
    assetDataUri("foto-retrofit-antes-depois.jpg"),
    assetDataUri("foto-retrofit-revestimento.jpg"),
    assetDataUri("foto-retrofit-caixa-aberta.jpg"),
    assetDataUri("foto-retrofit-caixa-fechada.jpg"),
    orc.incluir_tss ? assetDataUri("tss-como-funciona.jpg") : Promise.resolve(undefined),
  ]);

  const buffer = await renderToBuffer(
    createElement(OrcamentoPdf, {
      numero: orc.numero,
      cidade: cond?.cidade ?? "Santos",
      dataExtenso: dataPorExtenso(orc.data_orcamento),
      condominioNome: cond?.nome ?? "",
      condominioEndereco: enderecoLinha,
      administradora: cond?.administradora ?? null,
      valorPorHidrometro: gm?.valor_por_hidrometro ?? 0,
      assets: {
        header: aHeader,
        footer: aFooter,
        watermark: aWatermark,
        fotoIntervencao: aFotoInterv,
        fotoGerenciamento: aFotoGer,
        techem: aTechem,
        comoFunciona: aComoFunciona,
        retrofitAntesDepois: aRetroAntesDepois,
        retrofitRevestimento: aRetroRevestimento,
        retrofitCaixaAberta: aRetroCaixaAberta,
        retrofitCaixaFechada: aRetroCaixaFechada,
      },
      textos: {
        individualizacao: individualizacaoTexto,
        objetivo: tpl?.sec_objetivo ?? "",
        procedimento: tpl?.sec_procedimento_tecnico ?? "",
        intervencao: intervencaoTexto,
        tramites: tpl?.sec_tramites_administrativos ?? "",
        gerenciamento: tpl?.sec_gerenciamento_mensal ?? "",
        prazo: orc.prazo?.trim() || PRAZO_PADRAO,
        garantia: tpl?.sec_garantia ?? "",
      },
      tipos: tiposPdf,
    }) as Parameters<typeof renderToBuffer>[0],
  );

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="orcamento-${orc.numero}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
