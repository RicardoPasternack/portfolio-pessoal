import { prepararCamera } from "./camera.js";
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import dadosMao from "./mao-anatomica.glb";

import corPele from "./cor.png";
import relevoPele from "./relevo.png";

function prepararMapa(mapa)
{
    mapa.flipY = false;
    mapa.repeat.setScalar(1 / .21875);
    mapa.offset.set(-.34375 / .21875, -.78125 / .21875);
}

// Manga curta alinhada com o eixo do punho, em metros no espaço da malha.
function criarPunhoDeMalha()
{
    const posicoes = [], indices = [];
    const aneis = [
        [-.046, .037, .021], [-.0465, .0405, .0245],
        [-.044, .042, .026], [-.023, .041, .025],
        [-.021, .042, .026], [-.018, .044, .027],
        [.016, .046, .030], [.018, .045, .029]
    ];
    const lados = 192;
    for (const [z, largura, altura] of aneis)
    {
        for (let i = 0; i < lados; i++)
        {
            const angulo = i * 2 * Math.PI / lados;
            const canelado = .00045 * Math.cos(angulo * 48);
            posicoes.push(.031 - (z + .046) * .22 + (largura + canelado) * Math.cos(angulo),
                .052 + (altura + canelado) * Math.sin(angulo), z - .004 * Math.cos(angulo));
        }
    }
    for (let anel = 0; anel < aneis.length - 1; anel++)
    {
        for (let i = 0; i < lados; i++)
        {
            const a = anel * lados + i, b = anel * lados + (i + 1) % lados;
            indices.push(a, b, b + lados, a, b + lados, a + lados);
        }
    }
    const base = (aneis.length - 1) * lados;
    for (let i = 1; i < lados - 1; i++) indices.push(base, base + i, base + i + 1);
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute("position", new THREE.Float32BufferAttribute(posicoes, 3));
    geometria.setIndex(indices);
    geometria.computeVertexNormals();
    return new THREE.Mesh(geometria, new THREE.MeshStandardMaterial({
        color: 0x393738, roughness: .96, side: THREE.DoubleSide
    }));
}

function prepararArticulacoes(modelo)
{
    modelo.updateMatrixWorld(true);
    const repouso = { index: [5, 12, 5], middle: [9, 20, 8], ring: [13, 27, 13], pinky: [16, 31, 16], thumb: [4, 8, 4] };
    const vetor = () => new THREE.Vector3();
    const ponto = nome => modelo.getObjectByName(nome).getWorldPosition(vetor());
    const alvoPolegar = ponto("middle_01_r");
    alvoPolegar.y -= .035;
    const dedos = {};
    const valores = {};
    for (const [nome, angulos] of Object.entries(repouso))
    {
        valores[nome] = 20;
        dedos[nome] = angulos.map((angulo, i) =>
        {
            const osso = modelo.getObjectByName(nome + "_0" + (i + 1) + "_r");
            const origem = osso.getWorldPosition(vetor());
            const direcao = nome === "thumb" ? alvoPolegar.clone().sub(origem) : vetor().set(0, -1, 0);
            direcao.transformDirection(osso.matrixWorld.clone().invert());
            // O eixo longitudinal de cada falange no GLB é o seu próprio +Y.
            const eixo = vetor().set(0, 1, 0).cross(direcao).normalize();
            const limites = nome === "thumb" ? [34, 32, 48] : [62, 86, 62];
            return { osso, eixo, inicial: osso.quaternion.clone(), repouso: angulo, limite: limites[i] };
        });
    }

    function aplicar(nome, valor, angulos)
    {
        dedos[nome].forEach((junta, i) =>
        {
            const t = Math.max(0, (valor - 20) / 80);
            // A junta do meio inicia a curvatura e a ponta acompanha gradualmente.
            const progresso = Math.pow(t, [1.12, .88, 1.05][i]);
            const graus = valor <= 20 ? junta.repouso * valor / 20 :
                THREE.MathUtils.lerp(junta.repouso, junta.limite, progresso);
            junta.osso.quaternion.copy(junta.inicial);
            junta.osso.rotateOnAxis(junta.eixo, THREE.MathUtils.degToRad(angulos ? angulos[i]*valor/100 : graus));
        });
    }

    // Amostras ao longo das falanges no espaço do modelo, em metros.
    function contorno(nome)
    {
        const juntas = dedos[nome];
        const pontos = juntas.map(({osso}) => modelo.worldToLocal(osso.getWorldPosition(vetor())));
        const comprimento = { thumb: .028, index: .022, middle: .024, ring: .022, pinky: .019 };
        pontos.push(modelo.worldToLocal(juntas[2].osso.localToWorld(vetor().set(0, comprimento[nome], 0))));
        const raios = nome === "thumb" ? [.011, .011, .010, .006] : [.009, .0085, .0075, .005];
        const amostras = [];
        for (let i = 0; i < 3; i++)
        {
            for (let k = 0; k < 5; k++)
            {
                const t = k / 5;
                amostras.push({ centro: pontos[i].clone().lerp(pontos[i + 1], t),
                    raio: THREE.MathUtils.lerp(raios[i], raios[i + 1], t) });
            }
        }
        amostras.push({ centro: pontos[3], raio: raios[3] });
        return amostras;
    }

    function ajustarPolegar(angulos)
    {
        const vizinhos = ["index", "middle", "ring", "pinky"].flatMap(contorno);
        function toca(valor)
        {
            aplicar("thumb", valor, angulos);
            return contorno("thumb").some(a => vizinhos.some(b =>
                a.centro.distanceToSquared(b.centro) < (a.raio + b.raio) ** 2));
        }
        let anterior = 0;
        const desejado = angulos ? 100 : valores.thumb;
        for (let passo = 5; anterior < desejado; passo += 5)
        {
            const atual = Math.min(passo, desejado);
            if (toca(atual))
            {
                let superior = atual;
                for (let i = 0; i < 5; i++)
                {
                    const meio = (anterior + superior) / 2;
                    if (toca(meio)) superior = meio;
                    else anterior = meio;
                }
                break;
            }
            anterior = atual;
        }
        aplicar("thumb", anterior, angulos);
    }

    function dobrar(nome, valor)
    {
        valores[nome] = valor;
        if (nome !== "thumb") aplicar(nome, valor);
        ajustarPolegar();
    }
    function acompanhar(pose, direcoes, dt)
    {
        const nomes = ["thumb", "index", "middle", "ring", "pinky"];
        const aberturaPolegar = [];
        const destinoPolegar = [];
        const percentuais = nomes.map((nome,i) => {
            const soma = pose[i].reduce((a,b) => a+b,0);
            const maximo = dedos[nome].reduce((a,junta) => a+junta.limite,0);
            valores[nome] = Math.round(100*soma/maximo);
            dedos[nome].forEach((junta, j) => {
                const {osso, inicial} = junta;
                const anterior = osso.quaternion.clone();
                osso.quaternion.copy(inicial);
                osso.updateWorldMatrix(true,false);
                const local = direcoes[i][j].clone().transformDirection(osso.matrixWorld.clone().invert());
                // Nas juntas intermediárias e distais, a flexão ocorre no eixo
                // do esqueleto. Desvios laterais de profundidade deformavam a silhueta.
                const eixoLongitudinal = vetor().set(0,1,0);
                const direcaoFlexao = junta.eixo.clone().cross(eixoLongitudinal);
                const flexao = THREE.MathUtils.clamp(Math.atan2(local.dot(direcaoFlexao),local.y),
                    -.08, THREE.MathUtils.degToRad(junta.limite));
                const limiteLateral = i === 0 ? .48 : .24;
                const abertura = THREE.MathUtils.clamp(Math.atan2(local.dot(junta.eixo),Math.max(.35,local.y)),
                    -limiteLateral,limiteLateral);
                const [base,meio,ponta] = pose[i];
                const graus = [
                    i === 0 ? THREE.MathUtils.lerp(THREE.MathUtils.radToDeg(flexao),base,.55) :
                        Math.min(base,14+.75*meio),
                    meio,
                    i === 0 ? ponta : Math.min(ponta,8+.57*meio)
                ][j];
                const giro = new THREE.Quaternion().setFromAxisAngle(junta.eixo,
                    THREE.MathUtils.degToRad(graus));
                if (j === 0) giro.multiply(new THREE.Quaternion().setFromAxisAngle(direcaoFlexao,-abertura));
                if (i === 0 && j === 0) {
                    // A base do polegar acompanha a direção do metacarpo em dois eixos.
                    // A junta seguinte continua responsável pela dobra da falange.
                    const observado = new THREE.Quaternion().setFromUnitVectors(eixoLongitudinal,local);
                    giro.identity().rotateTowards(observado,1.12);
                }
                const destino = inicial.clone().multiply(giro);
                const diferenca = anterior.angleTo(destino);
                const resposta = 9 + Math.min(55,diferenca*90);
                const ganho = Math.min(-Math.expm1(-dt*resposta), 10*dt/Math.max(diferenca,.001));
                osso.quaternion.copy(anterior).slerp(destino, diferenca < .023 ? 0 : ganho);
                if (i === 0) {
                    aberturaPolegar.push(inicial);
                    destinoPolegar.push(osso.quaternion.clone());
                }
            });
            return valores[nome];
        });
        // Volume da palma na mesma referência métrica usada pelas falanges.
        const local = nome => modelo.worldToLocal(ponto(nome));
        const punho = local("hand_r");
        const longo = local("middle_01_r").sub(punho);
        const comprimento = longo.length();
        longo.normalize();
        const transversal = local("index_01_r").sub(local("pinky_01_r"));
        const largura = transversal.length();
        transversal.projectOnPlane(longo).normalize();
        const normal = transversal.clone().cross(longo);
        const centro = punho.clone().addScaledVector(longo,.56*comprimento);
        function invadePalma(nome) {
            return contorno(nome).slice(9).some(({centro:p,raio}) => {
                const delta = p.clone().sub(centro);
                return (delta.dot(longo)/(.41*comprimento+raio))**2 +
                    (delta.dot(transversal)/(.49*largura+raio))**2 +
                    (delta.dot(normal)/(.009+raio))**2 < 1;
            });
        }
        for (const nome of nomes.slice(1)) {
            if (!invadePalma(nome)) continue;
            const juntas = dedos[nome];
            const metas = juntas.map(j => j.osso.quaternion.clone());
            for (let passo=19; passo>=0; passo--) {
                juntas.forEach((j,k) => j.osso.quaternion.slerpQuaternions(j.inicial,metas[k],passo/20));
                if (!invadePalma(nome)) break;
            }
        }
        const vizinhos = nomes.slice(1).flatMap(contorno);
        function sobrepoe() {
            return invadePalma("thumb") || contorno("thumb").some(a => vizinhos.some(b =>
                a.centro.distanceToSquared(b.centro) < (.96*(a.raio+b.raio))**2));
        }
        // Conserva a direção observada e recua o polegar só quando há penetração.
        if (sobrepoe()) {
            let livre = 0, limite = 1;
            function interpolar(t) {
                dedos.thumb.forEach(({osso},j) => osso.quaternion.slerpQuaternions(aberturaPolegar[j],destinoPolegar[j],t));
            }
            for (let i=0; i<8; i++) {
                const meio = (livre+limite)/2;
                interpolar(meio);
                if (sobrepoe()) limite = meio;
                else livre = meio;
            }
            interpolar(livre);
        }
        return percentuais;
    }
    return {dobrar, acompanhar};
}

const visor = document.querySelector("#visor");
const estado = document.querySelector("#estado");

async function iniciar()
{
    try
    {
        const cena = new THREE.Scene();
        const camara = new THREE.PerspectiveCamera(34, 1, .1, 60);
        camara.position.set(-2.4, .8, 6.75);

        const renderizador = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderizador.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderizador.toneMapping = THREE.ACESFilmicToneMapping;
        renderizador.domElement.tabIndex = 0;
        renderizador.domElement.setAttribute("aria-label", "Mão tridimensional. Use as setas para mudar o ângulo.");
        visor.append(renderizador.domElement);

        const { scene: modelo } = await new GLTFLoader().parseAsync(dadosMao.buffer, "");
        const texturas = new THREE.TextureLoader();
        const [cor, relevo] = await Promise.all([texturas.loadAsync(corPele), texturas.loadAsync(relevoPele)]);
        const superficie = document.createElement("canvas");
        superficie.width = cor.image.width;
        superficie.height = cor.image.height;
        const pincel = superficie.getContext("2d");
        pincel.drawImage(cor.image, 0, 0);
        pincel.fillStyle = "rgba(218, 156, 133, .41)";
        pincel.fillRect(0, 0, superficie.width, superficie.height);
        cor.image = superficie;
        cor.needsUpdate = true;
        prepararMapa(cor);
        prepararMapa(relevo);
        cor.colorSpace = THREE.SRGBColorSpace;
        const {dobrar, acompanhar} = prepararArticulacoes(modelo);
        const cursores = document.querySelectorAll("#dedos input");
        for (const cursor of cursores)
        {
            cursor.addEventListener("input", () =>
            {
                dobrar(cursor.dataset.dedo, Number(cursor.value));
                desenhar();
            });
        }
        document.querySelector("#relaxar").addEventListener("click", () =>
        {
            for (const cursor of cursores)
            {
                cursor.value = cursor.defaultValue;
                dobrar(cursor.dataset.dedo, Number(cursor.value));
            }
            desenhar();
        });
        modelo.traverse(function (objeto)
        {
            if (objeto.isMesh)
            {
                objeto.material.map = cor;
                    objeto.material.color.set(0xffffff);
                    objeto.material.normalMap = relevo;
                    objeto.material.normalScale.set(.24, .24);
                    objeto.material.roughness = .64;
            }
        });
        modelo.add(criarPunhoDeMalha());
        const modeloEsquerdo = clone(modelo);
        const esquerda = prepararArticulacoes(modeloEsquerdo);
        for (const cursor of cursores) {
            const valor = Number(cursor.value);
            dobrar(cursor.dataset.dedo,valor);
            esquerda.dobrar(cursor.dataset.dedo,valor);
        }
        modelo.rotation.x = Math.PI / 2;
        modelo.updateMatrixWorld(true);
        const caixa = new THREE.Box3().setFromObject(modelo, true);
        const centro = caixa.getCenter(new THREE.Vector3());
        const tamanho = caixa.getSize(new THREE.Vector3());
        modelo.position.sub(centro);
        const mao = new THREE.Group();
        mao.add(modelo);
        mao.scale.setScalar(3.3 / tamanho.y);
        mao.rotation.z = -.17;
        const maoEsquerda = new THREE.Group();
        modeloEsquerdo.position.copy(modelo.position);
        modeloEsquerdo.quaternion.copy(modelo.quaternion);
        maoEsquerda.add(modeloEsquerdo);
        maoEsquerda.visible = false;
        cena.add(maoEsquerda);
        cena.add(mao, new THREE.HemisphereLight(0xfff5ec, 0xd4c8bd, 1.75));

        const principal = new THREE.DirectionalLight(0xfff3e5, 2.1);
        principal.position.set(-3, 6, 5);
        const preenchimento = new THREE.DirectionalLight(0xffffff, 1.3);
        preenchimento.position.set(4, 2, -4);
        cena.add(principal, preenchimento);

        const controles = new OrbitControls(camara, renderizador.domElement);
        controles.target.set(0, 0, 0);
        controles.enablePan = false;
        controles.minDistance = 5.3;
        controles.maxDistance = 15;
        controles.update();
        controles.saveState();

        const cameraDeCaptura = new THREE.OrthographicCamera(-1,1,1,-1,.1,60);
        let capturaAtiva = false;
        function desenhar()
        {
            if (!capturaAtiva) {
                renderizador.render(cena,camara);
                return;
            }
            const altura = camara.position.distanceTo(controles.target)*Math.tan(THREE.MathUtils.degToRad(camara.fov/2))/camara.zoom;
            cameraDeCaptura.top = altura;
            cameraDeCaptura.bottom = -altura;
            cameraDeCaptura.right = altura*camara.aspect;
            cameraDeCaptura.left = -cameraDeCaptura.right;
            cameraDeCaptura.position.copy(camara.position);
            cameraDeCaptura.quaternion.copy(camara.quaternion);
            cameraDeCaptura.updateProjectionMatrix();
            renderizador.render(cena,cameraDeCaptura);
        }

        controles.addEventListener("change", desenhar);
        new ResizeObserver(function ()
        {
            const { clientWidth, clientHeight } = visor;
            camara.aspect = clientWidth / clientHeight;
            camara.zoom = Math.min(1,camara.aspect/.85);
            camara.updateProjectionMatrix();
            renderizador.setSize(clientWidth, clientHeight, false);
            desenhar();
        }).observe(visor);

        renderizador.domElement.addEventListener("keydown", function (evento)
        {
            const passos = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            const passo = passos[evento.key];
            if (!passo) return;
            evento.preventDefault();
            const orbita = new THREE.Spherical().setFromVector3(camara.position.clone().sub(controles.target));
            orbita.theta += passo[0] * .14;
            orbita.phi += passo[1] * .14;
            orbita.makeSafe();
            camara.position.setFromSpherical(orbita).add(controles.target);
            controles.update();
        });

        document.querySelector("#repor").addEventListener("click", () => controles.reset());
        document.querySelector("#dedos").disabled = false;
        const rotacaoManual = mao.quaternion.clone();
        const escalaManual = mao.scale.clone();
        const cameraInicial = camara.quaternion.clone();
        function basePalma(punho,indicador,medio,minimo) {
            const y = medio.clone().sub(punho).normalize();
            const x = indicador.clone().sub(minimo);
            const z = x.clone().cross(y).normalize();
            x.crossVectors(y,z).normalize();
            return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
        }
        function pontoLocal(nome) {
            return mao.worldToLocal(modelo.getObjectByName(nome).getWorldPosition(new THREE.Vector3()));
        }
        const palma = ["hand_r","index_01_r","middle_01_r","pinky_01_r"].map(pontoLocal);
        const maos = new Map([
            ["Right",{grupo:mao,articular:acompanhar}],
            ["Left",{grupo:maoEsquerda,articular:esquerda.acompanhar}]
        ]);
        function moverMao({grupo,articular,visivel}, {pose,pontos,dt}, lado) {
            const sinal = lado === "Right" ? 1 : -1;
            grupo.scale.x *= sinal;
            const origem = basePalma(...palma.map(p => new THREE.Vector3(sinal*p.x,p.y,p.z)));
            const p = pontos.map(v => new THREE.Vector3(-v.x,-v.y,-v.z).applyQuaternion(cameraInicial));
            const destino = basePalma(p[0],p[5],p[9],p[17]).multiply(origem.invert());
            const distancia = grupo.quaternion.angleTo(destino);
            const ganho = !visivel ? 1 : distancia < .018 ? 0 :
                Math.min(-Math.expm1(-dt*(8+Math.min(45,65*distancia))), 8*dt/distancia);
            grupo.quaternion.slerp(destino,ganho);
            const ajuste = grupo.quaternion.clone().multiply(destino.clone().invert());
            const direcoes = [1,5,9,13,17].map(i => [0,1,2].map(j =>
                p[i+j+1].clone().sub(p[i+j]).normalize().applyQuaternion(ajuste)));
            return articular(pose,direcoes,dt);
        }
        prepararCamera(quadros => {
            capturaAtiva = true;
            const dupla = quadros.size === 2;
            for (const [lado,estadoMao] of maos) {
                const quadro = quadros.get(lado);
                const {grupo} = estadoMao;
                grupo.visible = Boolean(quadro);
                if (quadro) {
                    grupo.scale.copy(escalaManual).multiplyScalar(dupla ? .62 : 1);
                    grupo.position.set(dupla ? (lado === "Left" ? -1.12 : 1.12) : 0,0,0)
                        .applyQuaternion(cameraInicial);
                    const valores = moverMao(estadoMao,quadro,lado);
                    if (lado === "Right" || !dupla) cursores.forEach((cursor,i) => { cursor.value = valores[i]; });
                }
                estadoMao.visivel = grupo.visible;
            }
            desenhar();
        }, () => {
            capturaAtiva = false;
            for (const estadoMao of maos.values()) estadoMao.visivel = false;
            mao.visible = true;
            maoEsquerda.visible = false;
            mao.position.set(0,0,0);
            mao.scale.copy(escalaManual);
            mao.quaternion.copy(rotacaoManual);
            for (const cursor of cursores) dobrar(cursor.dataset.dedo,Number(cursor.value));
            desenhar();
        });
        estado.textContent = "";
    }
    catch (erro)
    {
        estado.textContent = "Não foi possível mostrar o modelo. Verifique se o navegador permite WebGL.";
        console.error(erro);
    }
}

iniciar();
