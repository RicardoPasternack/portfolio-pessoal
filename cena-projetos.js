import * as THREE from "./vendor/three.module.js";

export function createProjectScene(canvas) {
    const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.autoClear = false;
    const tunnel = new THREE.Scene();
    const tunnelCamera = new THREE.PerspectiveCamera(63, 1, .1, 100);
    tunnelCamera.position.z = 8;
    const spiral = new THREE.Group();
    spiral.position.set(1.1, -.55, 0);
    tunnel.add(spiral);
    for (let i = 0; i < 16; i++) {
        const points = Array.from({length:95}, (_, j) => {
            const t = j / 94;
            const radius = .19 + t ** 1.7 * 12;
            const angle = i * Math.PI / 8 + t * 3.1;
            return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), -27 + t * 32);
        });
        const curve = new THREE.CatmullRomCurve3(points);
        for (const [width, opacity] of [[.027,.76],[.093,.17],[.19,.055]]) {
            spiral.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 90, width, 5),
                new THREE.MeshBasicMaterial({color:0xff7b20, transparent:true, opacity,
                    depthWrite:false, blending:THREE.AdditiveBlending})));
        }
    }
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 30);
    camera.position.z = 12;
    scene.add(new THREE.HemisphereLight(0xffe7d3, 0x442016, 2.2));
    const key = new THREE.DirectionalLight(0xffc099, 2.3);
    key.position.set(-3, 5, 7);
    scene.add(key);
    const hand = new THREE.Group();
    scene.add(hand);
    const skin = new THREE.MeshStandardMaterial({color:0xbd7759, roughness:.68});
    const nail = new THREE.MeshStandardMaterial({color:0xe19c86, roughness:.45});
    const sphere = new THREE.SphereGeometry(1, 24, 16);
    function volume(position, scale, material = skin) {
        const mesh = new THREE.Mesh(sphere, material);
        mesh.position.set(...position);
        mesh.scale.set(...scale);
        hand.add(mesh);
        return mesh;
    }
    function digit(joints, radii) {
        const points = joints.map(joint => new THREE.Vector3(...joint));
        const curve = new THREE.CatmullRomCurve3(points);
        const frames = curve.computeFrenetFrames(32, false);
        const geometry = new THREE.TubeGeometry(curve, 32, 1, 14);
        const vertices = geometry.attributes.position;
        for (let ring = 0; ring <= 32; ring++) {
            const t = ring / 32;
            const at = t * (radii.length - 1);
            const i = Math.min(radii.length - 2, Math.floor(at));
            const radius = THREE.MathUtils.lerp(radii[i], radii[i+1], at-i);
            const center = curve.getPointAt(t);
            for (let j = 0; j <= 14; j++) {
                const angle = j / 14 * Math.PI * 2;
                const point = center.clone()
                    .addScaledVector(frames.normals[ring], -radius * Math.cos(angle))
                    .addScaledVector(frames.binormals[ring], radius * Math.sin(angle));
                vertices.setXYZ(ring * 15 + j, point.x, point.y, point.z);
            }
        }
        geometry.computeVertexNormals();
        hand.add(new THREE.Mesh(geometry, skin));
    }
    volume([0,-.98,-.04],[.38,.92,.28]);
    volume([0,-.16,0],[.58,.73,.34]);
    volume([-.31,-.3,.17],[.34,.45,.24]);
    digit([[-.34,.23,0],[-.47,.86,.03],[-.62,1.43,.03],[-.77,2,.02],[-.78,2.08,.02]], [.21,.19,.16,.12,.001]);
    volume([-.74,1.89,.125],[.085,.15,.035],nail).rotation.z=.25;
    digit([[-.29,-.46,.13],[-.66,-.26,.24],[-.97,-.03,.34],[-1.14,.06,.34]], [.26,.22,.15,.001]);
    for (const [x,y,z] of [[-.04,.42,.16],[.24,.34,.12],[.46,.14,.04]]) {
        digit([[x,y-.18,z],[x-.05,y+.32,z+.06],[x-.19,y+.23,z+.42],[x-.21,y-.12,z+.5],[x-.2,y-.22,z+.48]],
            [.20,.185,.16,.13,.001]);
        volume([x-.2,y-.1,z+.59],[.082,.12,.035],nail);
    }
    let width, height;
    const tip = new THREE.Vector3(-.78,2.08,.02);
    return (area, angle) => {
        if (width !== area.width || height !== area.height) {
            width = area.width; height = area.height;
            renderer.setSize(width, height, false);
            tunnelCamera.aspect = width / height;
            tunnelCamera.updateProjectionMatrix();
            camera.left = -4 * width / height;
            camera.right = -camera.left;
            camera.top = 4;
            camera.bottom = -4;
            camera.updateProjectionMatrix();
        }
        hand.position.set(camera.right * .08, -2.6, 0);
        hand.scale.setScalar(width < 500 ? .78 : 1.12);
        hand.rotation.set(.12, Math.sin(angle * .8) * .14 - .22, -.09);
        spiral.rotation.z = angle;
        renderer.clear();
        renderer.render(tunnel, tunnelCamera);
        renderer.clearDepth();
        renderer.render(scene, camera);
        const point = hand.localToWorld(tip.clone()).project(camera);
        return {x:(point.x+1)*width/2, y:(1-point.y)*height/2};
    };
}
