// só o que o site usa do three.js (o esbuild descarta o resto)
export {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, LineSegments, InstancedMesh,
  Points, PointsMaterial, CanvasTexture, AdditiveBlending, NormalBlending,
  BufferGeometry, BufferAttribute, PlaneGeometry, IcosahedronGeometry, CylinderGeometry,
  MeshLambertMaterial, MeshBasicMaterial, MeshDepthMaterial, LineBasicMaterial, LineDashedMaterial, WebGLRenderTarget, RGBADepthPacking,
  HemisphereLight, DirectionalLight, AmbientLight,
  Vector2, Vector3, Matrix4, Quaternion, Euler, Color, Plane, Box3, Sphere, Spherical, Raycaster, Object3D,
  MathUtils, Clock,
  FrontSide, BackSide, DoubleSide, PCFSoftShadowMap, PCFShadowMap, VSMShadowMap, SRGBColorSpace, NoToneMapping,
  AlwaysStencilFunc, NotEqualStencilFunc, EqualStencilFunc, IncrementWrapStencilOp, DecrementWrapStencilOp, ReplaceStencilOp, KeepStencilOp, ZeroStencilOp,
  REVISION
} from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
