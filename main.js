const canvas = document.getElementById("shaderCanvas");
const gl = canvas.getContext("webgl");

if (!gl) {
  alert("Unable to initialize WebGL. Your browser or machine may not support it.");
  throw new Error("WebGL not supported");
}

const vertexSource = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;
precision highp int;

uniform vec3 iResolution;
uniform float iTime;
uniform vec4 iMouse;
uniform float iZoom;
uniform int iShaderIndex;

// Galaxy Trip shader
// https://www.shadertoy.com/view/lslSDS

// Increase pass count for a denser effect
#define PASS_COUNT 4

float fBrightness = 2.5;

// Number of angular segments
float fSteps = 121.0;

float fParticleSize = 0.015;
float fParticleLength = 0.5 / 60.0;

// Min and Max star position radius. Min must be present to prevent stars too near camera
float fMinDist = 0.8;
float fMaxDist = 5.0;

float fRepeatMin = 1.0;
float fRepeatMax = 2.0;

// fog density
float fDepthFade = 0.8;

float Random(float x)
{
  return fract(sin(x * 123.456) * 23.4567 + sin(x * 345.678) * 45.6789 + sin(x * 456.789) * 56.789);
}

vec3 GetParticleColour( const in vec3 vParticlePos, const in float fParticleSize, const in vec3 vRayDir )
{
  vec2 vNormDir = normalize(vRayDir.xy);
  float d1 = dot(vParticlePos.xy, vNormDir.xy) / length(vRayDir.xy);
  vec3 vClosest2d = vRayDir * d1;

  vec3 vClampedPos = vParticlePos;

  vClampedPos.z = clamp(vClosest2d.z, vParticlePos.z - fParticleLength, vParticlePos.z + fParticleLength);

  float d = dot(vClampedPos, vRayDir);

  vec3 vClosestPos = vRayDir * d;

  vec3 vDeltaPos = vClampedPos - vClosestPos;

  float fClosestDist = length(vDeltaPos) / fParticleSize;
  float fShade = clamp(1.0 - fClosestDist, 0.0, 1.0);

  if (d < 3.0)
  {
    fClosestDist = max(abs(vDeltaPos.x), abs(vDeltaPos.y)) / fParticleSize;
    float f = clamp(1.0 - 0.8*fClosestDist, 0.0, 1.0);
    fShade += f*f*f*f;
    fShade *= fShade;
  }

  fShade = fShade * exp2(-d * fDepthFade) * fBrightness;
  return vec3(fShade);
}

vec3 GetParticlePos( const in vec3 vRayDir, const in float fZPos, const in float fSeed )
{
  float fAngle = atan(vRayDir.x, vRayDir.y);
  float fAngleFraction = fract(fAngle / (3.14 * 2.0));

  float fSegment = floor(fAngleFraction * fSteps + fSeed) + 0.5 - fSeed;
  float fParticleAngle = fSegment / fSteps * (3.14 * 2.0);

  float fSegmentPos = fSegment / fSteps;
  float fRadius = fMinDist + Random(fSegmentPos + fSeed) * (fMaxDist - fMinDist);

  float tunnelZ = vRayDir.z / length(vRayDir.xy / fRadius);

  tunnelZ += fZPos;

  float fRepeat = fRepeatMin + Random(fSegmentPos + 0.1 + fSeed) * (fRepeatMax - fRepeatMin);

  float fParticleZ = (ceil(tunnelZ / fRepeat) - 0.5) * fRepeat - fZPos;

  return vec3( sin(fParticleAngle) * fRadius, cos(fParticleAngle) * fRadius, fParticleZ );
}

vec3 Starfield( const in vec3 vRayDir, const in float fZPos, const in float fSeed )
{
  vec3 vParticlePos = GetParticlePos(vRayDir, fZPos, fSeed);

  return GetParticleColour(vParticlePos, fParticleSize, vRayDir);
}

vec3 RotateX( const in vec3 vPos, const in float fAngle )
{
  float s = sin(fAngle); float c = cos(fAngle);
  return vec3( vPos.x, c * vPos.y + s * vPos.z, -s * vPos.y + c * vPos.z);
}

vec3 RotateY( const in vec3 vPos, const in float fAngle )
{
  float s = sin(fAngle); float c = cos(fAngle);
  return vec3( c * vPos.x + s * vPos.z, vPos.y, -s * vPos.x + c * vPos.z);
}

vec3 RotateZ( const in vec3 vPos, const in float fAngle )
{
  float s = sin(fAngle); float c = cos(fAngle);
  return vec3( c * vPos.x + s * vPos.y, -s * vPos.x + c * vPos.y, vPos.z);
}

// Simplex Noise by IQ
vec2 hash( vec2 p )
{
  p = vec2( dot(p,vec2(127.1,311.7)),
        dot(p,vec2(269.5,183.3)) );

  return -1.0 + 2.0*fract(sin(p)*43758.5453123);
}

float noise( in vec2 p )
{
  const float K1 = 0.366025404; // (sqrt(3)-1)/2;
  const float K2 = 0.211324865; // (3-sqrt(3))/6;

  vec2 i = floor( p + (p.x+p.y)*K1 );

  vec2 a = p - i + (i.x+i.y)*K2;
  vec2 o = (a.x>a.y) ? vec2(1.0,0.0) : vec2(0.0,1.0); //vec2 of = 0.5 + 0.5*vec2(sign(a.x-a.y), sign(a.y-a.x));
  vec2 b = a - o + K2;
  vec2 c = a - 1.0 + 2.0*K2;

  vec3 h = max( 0.5-vec3(dot(a,a), dot(b,b), dot(c,c) ), 0.0 );

  vec3 n = h*h*h*h*vec3( dot(a,hash(i+0.0)), dot(b,hash(i+o)), dot(c,hash(i+1.0)));

  return dot( n, vec3(70.0) );

}

const mat2 m = mat2( 0.80,  0.60, -0.60,  0.80 );

float fbm4( in vec2 p )
{
  float f = 0.0;
  f += 0.5000*noise( p ); p = m*p*2.02;
  f += 0.2500*noise( p ); p = m*p*2.03;
  f += 0.1250*noise( p ); p = m*p*2.01;
  f += 0.0625*noise( p );
  return f;
}

float marble(in vec2 p)
{
  return cos(p.x+fbm4(p));
}

float dowarp ( in vec2 q, out vec2 a, out vec2 b )
{
  float ang=0.;
  ang = 1.2345 * sin (33.33); //0.015*iTime);
  mat2 m1 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  ang = 0.2345 * sin (66.66); //0.021*iTime);
  mat2 m2 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));

  a = vec2( marble(m1*q), marble(m2*q+vec2(1.12,0.654)) );

  ang = 0.543 * cos (13.33); //0.011*iTime);
  m1 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  ang = 1.128 * cos (53.33); //0.018*iTime);
  m2 = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));

  b = vec2( marble( m2*(q + a)), marble( m1*(q + a) ) );

  return marble( q + b +vec2(0.32,1.654));
}

// -----------------------------------------------

// Galaxy Trip shader
void mainImageGalaxy( out vec4 fragColor, in vec2 fragCoord )
{
  vec2 uv = fragCoord.xy / iResolution.xy;
  vec2 q = 2.0*uv-1.0;
  q.y *= iResolution.y/iResolution.x;
  q *= iZoom;

  // camera
  vec3 rd = normalize(vec3( q.x, q.y, 1. ));
  vec3 euler = vec3(
    sin(iTime * 0.2) * 0.625,
    cos(iTime * 0.1) * 0.625,
    iTime * 0.1 + sin(iTime * 0.3) * 0.5);

  if(iMouse.z > 0.0)
  {
    euler.x = -((iMouse.y / iResolution.y) * 2.0 - 1.0);
    euler.y = -((iMouse.x / iResolution.x) * 2.0 - 1.0);
    euler.z = 0.0;
  }
  rd = RotateX(rd, euler.x);
  rd = RotateY(rd, euler.y);
  rd = RotateZ(rd, euler.z);

  // Nebulae Background
  float pi = 3.141592654;
  q.x = 0.5 + atan(rd.z, rd.x)/(2.0*pi);
  q.y = 0.5 - asin(rd.y)/pi + 0.512 + 0.001*iTime;
  q *= 2.34;

  vec2 wa = vec2(0.);
  vec2 wb = vec2(0.);
  float f = dowarp(q, wa, wb);
  f = 0.5+0.5*f;

  vec3 col = vec3(f);
  float wc = 0.;
  wc = f;
  col = vec3(wc, wc*wc, wc*wc*wc);
  wc = abs(wa.x);
  col -= vec3(wc*wc, wc, wc*wc*wc);
  wc = abs(wb.x);
  col += vec3(wc*wc*wc, wc*wc, wc);
  col *= 0.7;
  col.x = pow(col.x, 2.18);
  col.z = pow(col.z, 1.88);
  col = smoothstep(0., 1., col);
  col = 0.5 - (1.4*col-0.7)*(1.4*col-0.7);
  col = 0.75*sqrt(col);
  col *= 1. - 0.5*fbm4(8.*q);
  col = clamp(col, 0., 1.);

  // StarField
  float fShade = 0.0;
  float a = 0.2;
  float b = 10.0;
  float c = 1.0;
  float fZPos = 5.0;// + iTime * c + sin(iTime * a) * b;
  float fSpeed = 0.0; //c + a * b * cos(a * iTime);

  fParticleLength = 0.25 * fSpeed / 60.0;

  float fSeed = 0.0;

  vec3 vResult = vec3(0.0);

  vec3 red = vec3(0.7,0.4,0.3);
  vec3 blue = vec3(0.3,0.4,0.7);
  vec3 tint = vec3(0.0);
  float ti = 1.0/float(PASS_COUNT-1);
  float t = 0.0;
  for(int i=0; i<PASS_COUNT; i++)
  {
    tint = mix(red,blue,t);
    vResult += 1.1*tint*Starfield(rd, fZPos, fSeed);
    t += ti;
    fSeed += 1.234;
    rd = RotateX(rd, 0.25*euler.x);
  }

  col += sqrt(vResult);

  // Vignetting
  vec2 r = -1.0 + 2.0*(uv);
  float vb = max(abs(r.x), abs(r.y));
  col *= (0.15 + 0.85*(1.0-exp(-(1.0-vb)*30.0)));
  fragColor = vec4( col, 1.0 );
}

const int MAX_ITER = 18;

float field(vec3 p, float s, int iter)
{
  float accum = s / 4.0;
  float prev = 0.0;
  float tw = 0.0;
  for (int i = 0; i < MAX_ITER; ++i)
  {
    if (i >= iter)
    {
      break;
    }
    float mag = dot(p, p);
    p = abs(p) / mag + vec3(-0.5, -0.4, -1.487);
    float w = exp(-float(i) / 5.0);
    accum += w * exp(-9.025 * pow(abs(mag - prev), 2.2));
    tw += w;
    prev = mag;
  }
  return max(0.0, 5.2 * accum / tw - 0.65);
}

vec3 nrand3(vec2 co)
{
  vec3 a = fract(cos(co.x*8.3e-3 + co.y) * vec3(1.3e5, 4.7e5, 2.9e5));
  vec3 b = fract(sin(co.x*0.3e-3 + co.y) * vec3(8.1e5, 1.0e5, 0.1e5));
  vec3 c = mix(a, b, 0.5);
  return c;
}

vec4 starLayer(vec2 p, float time)
{
  vec2 seed = 1.9 * p.xy;
  seed = floor(seed * max(iResolution.x, 600.0) / 1.5);
  vec3 rnd = nrand3(seed);
  vec4 col = vec4(pow(rnd.y, 17.0));
  float mul = 10.0 * rnd.x;
  col.xyz *= sin(time * mul + mul) * 0.25 + 1.0;
  return col;
}

void mainImageKaliset( out vec4 fragColor, in vec2 fragCoord )
{
  float time = iTime / (iResolution.x / 1000.0);

  // first layer of the kaliset fractal
  vec2 uv = 2.0 * fragCoord / iResolution.xy - 1.0;
  vec2 uvs = uv * iResolution.xy / max(iResolution.x, iResolution.y);
  vec3 p = vec3(uvs / 2.5, 0.0) + vec3(0.8, -1.3, 0.0);
  p += 0.45 * vec3(sin(time / 32.0), sin(time / 24.0), sin(time / 64.0));

  // adjust first layer position based on mouse movement
  p.x += mix(-0.02, 0.02, (iMouse.x / iResolution.x));
  p.y += mix(-0.02, 0.02, (iMouse.y / iResolution.y));

  float freqs[4];
  freqs[0] = 0.45;
  freqs[1] = 0.4;
  freqs[2] = 0.15;
  freqs[3] = 0.9;

  float t = field(p, freqs[2], 13);
  float v = (1.0 - exp((abs(uv.x) - 1.0) * 6.0)) * (1.0 - exp((abs(uv.y) - 1.0) * 6.0));

  // second layer of the kaliset fractal
  vec3 p2 = vec3(uvs / (4.0 + sin(time * 0.11) * 0.2 + 0.2 + sin(time * 0.15) * 0.3 + 0.4), 4.0) + vec3(2.0, -1.3, -1.0);
  p2 += 0.16 * vec3(sin(time / 32.0), sin(time / 24.0), sin(time / 64.0));

  // adjust second layer position based on mouse movement
  p2.x += mix(-0.01, 0.01, (iMouse.x / iResolution.x));
  p2.y += mix(-0.01, 0.01, (iMouse.y / iResolution.y));
  float t2 = field(p2, freqs[3], 18);
  vec4 c2 = mix(0.5, 0.2, v) * vec4(5.5 * t2 * t2 * t2, 2.1 * t2 * t2, 2.2 * t2 * freqs[0], t2);

  // add stars (source: https://glslsandbox.com/e#6904.0)
  vec4 starColour = vec4(0.0);
  starColour += starLayer(p.xy, time); // add first layer of stars
  starColour += starLayer(p2.xy, time); // add second layer of stars

  const float brightness = 1.0;
  vec4 colour = mix(freqs[3] - 0.3, 1.0, v) * vec4(1.5 * freqs[2] * t * t * t, 1.2 * freqs[1] * t * t, freqs[3] * t, 1.0) + c2 + starColour;
  fragColor = vec4(brightness * colour.xyz, 1.0);
}

// WaveletNoise by BigWigs, Voronoi by IQ.
vec3 erot(vec3 p, vec3 ax, float ro)
{
  return mix(dot(p,ax)*ax,p,cos(ro))+sin(ro)*cross(ax,p);
}

float WaveletNoise(vec3 p, float z, float k) {
  // https://www.shadertoy.com/view/wsBfzK
  float d=0.,s=1.,m=0., a;
  for(float i=0.; i<3.; i++) {
    vec3 q = p*s, g=fract(floor(q)*vec3(123.34,233.53,314.15));
    g += dot(g, g+23.234);
    a = fract(g.x*g.y)*1e3 +z*(mod(g.x+g.y, 2.)-1.); // add vorticity
    q = (fract(q)-.5);
    q = erot(q, normalize(tan(g+.1)), a);
    d += sin(q.x*10.+z)*smoothstep(.25, .0, dot(q,q))/s;
    p = erot(p,normalize(vec3(-1,1,0)),atan(sqrt(2.)))+i; //rotate along the magic angle
    m += 1./s;
    s *= k;
  }
  return d/m;
}

vec3 hash( vec3 x )
{
  x = vec3( dot(x,vec3(127.1,311.7, 74.7)),
        dot(x,vec3(269.5,183.3,246.1)),
        dot(x,vec3(113.5,271.9,124.6)));
  return fract(sin(x)*43758.5453123);
}

// returns closest, second closest, and cell id
vec3 voronoi( in vec3 x )
{
  vec3 p = floor( x );
  vec3 f = fract( x );

  float id = 0.0;
  vec2 res = vec2( 100.0 );
  for( int k=-1; k<=1; k++ )
  for( int j=-1; j<=1; j++ )
  for( int i=-1; i<=1; i++ )
  {
    vec3 b = vec3( float(i), float(j), float(k) );
    vec3 r = vec3( b ) - f + hash( p + b );
    float d = dot( r, r );

    if( d < res.x )
    {
      id = dot( p+b, vec3(1.0,57.0,113.0 ) );
      res = vec2( d, res.x );
    }
    else if( d < res.y )
    {
      res.y = d;
    }
  }

  return vec3( sqrt( res ), abs(id) );
}

// starfield hack :)
float stars(vec3 pp1)
{
  float f;
  vec3 vv = voronoi(pp1);
  f = vv.x;
  float size = abs(sin((vv.z*32.3215))*9.0);
  f = 1.0-(f*(19.0+size));
  float twink = 0.5+sin(f+iTime*1.3+vv.z)*0.5;
  f = clamp(f+(twink*0.2),0.0,1.0);
  return f;
}

#define brightness -7.
#define saturation 0.95

void mainImageWavelet( out vec4 fragColor, in vec2 fragCoord )
{
  vec2 uv=fragCoord.xy/iResolution.xy-.5;
  uv.y*=iResolution.y/iResolution.x;
  vec3 dir=vec3(uv*0.8,1.);
  float time=iTime*0.04;

  // rotation (fixed, no mouse interaction)
  vec2  mm = vec2(0.0);
  float a1=0.5+(mm.x*0.5);
  float a2=0.8+(mm.y*0.8);

  mat2 rot1=mat2(cos(a1),sin(a1),-sin(a1),cos(a1));
  mat2 rot2=mat2(cos(a2),sin(a2),-sin(a2),cos(a2));
  dir.xz*=rot1;
  dir.xy*=rot2;
  vec3 from=vec3(1.,.5,.75);
  from+=vec3(time*1.8,time,-5.);
  from.xz*=rot1;
  from.xy*=rot2;

  // volumetric
  float s=0.1;
  float fade=1.;
  vec3 v=vec3(0.);
  for (int r=0; r<25; r++)
  {
    vec3 p=from+s*dir*.5;
    vec3 p2 = p*2.9;
    float a = WaveletNoise(p2, 0.0, 1.9)*2.0 - 1.0;
    a *= a * a;
    v += vec3(s, s*s, s*s*s*s)* a * brightness * fade;
    fade *= 0.905;
    s += 0.032*1.55;
  }

  // Star hack
  float f = 1.0;
  vec3 pp1=from+dir*1.1;
  f = stars(pp1*20.0);
  pp1=from+dir*1.35;
  f = max(f,stars(pp1*20.0));
  pp1=from+dir*1.7;
  f = max(f,stars(pp1*20.0));

  v=mix(vec3(length(v)),v,saturation);
  v = clamp(v.gbr*0.01,vec3(0.0),vec3(1.0));
  v+=v*f;  // dirty starblend
  fragColor = vec4(v,1.);
}

#define BACKGROUND_COLOR vec3(0.1, 0.2, 0.6)
#define SECONDARY_COLOR vec3(0.49, 0.45, 0.655)
#define BIG_STAR_SIZE 16.
#define MEDIUM_STAR_RATIO 0.3
#define BIG_STAR_CHANCE 0.1
#define STAR_COLOR vec3(0.9, 0.7, 1.0)
#define SPACE_DUST_COLOR vec3(0.432941, 0.38627, 0.69020)

float randNebula(vec2 n) {
  return fract(sin(dot(n, vec2(12.9898, 4.1414))) * 43758.5453);
}

float noiseNebula(vec2 p){
  vec2 ip = floor(p);
  vec2 u = fract(p);
  u = u*u*(3.0-2.0*u);

  float res = mix(
    mix(randNebula(ip),randNebula(ip+vec2(1.0,0.0)),u.x),
    mix(randNebula(ip+vec2(0.0,1.0)),randNebula(ip+vec2(1.0,1.0)),u.x),u.y);
  return res*res;
}

vec3 hashNebula(vec3 p3)
{
  p3 = fract(p3 * vec3(.1031,.11369,.13787));
  p3 += dot(p3, p3.yxx+19.19);
  return -1.0 + 2.0 * fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));
}

float voronoiNebula(vec2 n, float t) {
  vec3 p = vec3(n.x, n.y, t);
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;

  vec3 i = floor(p + (p.x + p.y + p.z) * K1);
  vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);

  vec3 e = step(vec3(0.0), d0 - d0.yzx);
  vec3 i1 = e * (1.0 - e.zxy);
  vec3 i2 = 1.0 - e.zxy * (1.0 - e);

  vec3 d1 = d0 - (i1 - 1.0 * K2);
  vec3 d2 = d0 - (i2 - 2.0 * K2);
  vec3 d3 = d0 - (1.0 - 3.0 * K2);

  vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  vec4 q = h * h * h * h * vec4(dot(d0, hashNebula(i)), dot(d1, hashNebula(i + i1)), dot(d2, hashNebula(i + i2)), dot(d3, hashNebula(i + 1.0)));

  return dot(vec4(50.), q);

}

#define VORONOI_FBM_MAX 12
float voronoiFbm(vec2 p, int iter)
{
  float f = 0.0;
  float a = 1.0;
  float norm = 0.0;

  for (int i = 0; i < VORONOI_FBM_MAX; i++) {
    if (i >= iter) {
      break;
    }
    f += a * abs(voronoiNebula(p, 0.0));
    norm += a;
    p *= 2.0;
    a *= 0.65;
  }

  return 1.0 - f / norm;
}

#define FBM_MAX 20
float fbmNebula(vec2 p, int iter, float freq, float amp)
{
  float n = 0.0;
  float a = 1.0;
  float norm = 0.0;
  for(int i = 0; i < FBM_MAX; ++i)
  {
    if (i >= iter) {
      break;
    }
    n += noiseNebula(p) * a;
    norm += a;
    p *= freq;
    a *= amp;
  }
  return n / norm;
}

float fbmNebula(vec2 p, int iter)
{
  return fbmNebula(p, iter, 2.0, 0.5);
}

vec3 starColor(vec2 p)
{
  return sin(vec3(.2, .3, .9)*fract(randNebula(p + vec2(7.91, 246.792))*2345.2)*123.2)*vec3(0.15, 0.1, 0.15) + 0.75;
}

void stars(inout vec3 col, vec2 fragCoord, float density)
{
  vec2 p = fragCoord;
  if(randNebula(vec2(ivec2(fragCoord / 2.0)) * 2.0) < MEDIUM_STAR_RATIO)
    fragCoord = vec2(ivec2(fragCoord / 2.0)) * 2.0;
  vec3 star = col * 0.5 + 0.5 * starColor(p);

  if(randNebula(fragCoord + vec2(1071.52, -662.1)) > 0.0) return;
  col = star;
}

void bigStars(inout vec3 col, vec2 fragCoord, float density)
{
  vec2 p = vec2(ivec2(fragCoord / BIG_STAR_SIZE)) * BIG_STAR_SIZE;
  float star_size = BIG_STAR_SIZE * pow(randNebula(p), 2.0);
  vec3 star = col * 0.5 + 0.5 * starColor(p);
  float d = max(1.0 - distance(p + star_size * 0.5, fragCoord) / star_size * 2.0, 0.0);
  star += d * d * d * d;

  if(randNebula(p + vec2(6181.616, 9028.1)) > BIG_STAR_CHANCE) return;
  col = mix(col, star, d * d * d);
}

vec3 rgb2hsv(vec3 c)
{
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void mainImageNebula( out vec4 fragColor, in vec2 fragCoord )
{
  vec2 uv = fragCoord/iResolution.xy;

  vec3 col = BACKGROUND_COLOR; // Background
  float primary = sqrt(fbmNebula(uv * 3.0 + vec2(6.175, -23.612), 8, 1.5, 0.5)); // Space lighness
  float secondary = fbmNebula(uv * 4.0, 8);
  float nebula = 4.0 * pow(fbmNebula(uv * 4.0 + vec2(-12.1, 2.62), 18, 2.0, 0.5), 5.0);
  float space = primary * secondary * nebula;
  vec3 variation = normalize(vec3(fbmNebula((uv + vec2(11.61)) * 2.0, 8), fbmNebula((uv - vec2(2.11)) * 2.0, 8), fbmNebula((uv + vec2(66.61)) * 2.0, 8)));

  col *= space;
  col = mix(col, secondary * SECONDARY_COLOR, 0.5); // Nebula
  col = mix(variation, col, 0.93);
  col += SPACE_DUST_COLOR * vec3(pow(fbmNebula(uv * 12.0, 18, 2.0, 0.5), 3.0) * 0.5);
  col += vec3(0.7, 0.6, 0.5) * nebula;
  stars(col, fragCoord, space);
  bigStars(col, fragCoord, space);
  col /= 1.0 + vec3(1.0, 1.3, 1.5) * (4.0 * vec3(pow(max(voronoiFbm(uv * 2.0, 8), 0.0), 6.0))); // Voronoi (stripes of emptiness)
  col = rgb2hsv(col);
  vec2 fixedMouse = vec2(iResolution.x * 0.2, 0.0);
  col *= vec3(1.0, 1.0 + fixedMouse.x / 500.0, 1.0 + fixedMouse.y / 500.0);
  col = hsv2rgb(col);

  fragColor = vec4(col,1.0);
}

void main() {
  vec4 color;
  if (iShaderIndex == 0) {
    mainImageKaliset(color, gl_FragCoord.xy);
  } else if (iShaderIndex == 1) {
    mainImageGalaxy(color, gl_FragCoord.xy);
  } else if (iShaderIndex == 2) {
    mainImageWavelet(color, gl_FragCoord.xy);
  } else {
    mainImageNebula(color, gl_FragCoord.xy);
  }
  gl_FragColor = color;
}
`;

function createShader(glContext, type, source) {
  const shader = glContext.createShader(type);
  glContext.shaderSource(shader, source);
  glContext.compileShader(shader);
  if (!glContext.getShaderParameter(shader, glContext.COMPILE_STATUS)) {
    const info = glContext.getShaderInfoLog(shader);
    glContext.deleteShader(shader);
    throw new Error(`Shader compile failed: ${info}`);
  }
  return shader;
}

function createProgram(glContext, vsSource, fsSource) {
  const vertexShader = createShader(glContext, glContext.VERTEX_SHADER, vsSource);
  const fragmentShader = createShader(glContext, glContext.FRAGMENT_SHADER, fsSource);
  const program = glContext.createProgram();
  glContext.attachShader(program, vertexShader);
  glContext.attachShader(program, fragmentShader);
  glContext.linkProgram(program);
  if (!glContext.getProgramParameter(program, glContext.LINK_STATUS)) {
    const info = glContext.getProgramInfoLog(program);
    glContext.deleteProgram(program);
    throw new Error(`Program link failed: ${info}`);
  }
  return program;
}

const program = createProgram(gl, vertexSource, fragmentSource);
gl.useProgram(program);

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
const vertices = new Float32Array([
  -1, -1,
   3, -1,
  -1,  3,
]);
gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

const positionLocation = gl.getAttribLocation(program, "aPosition");
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

const iResolutionLocation = gl.getUniformLocation(program, "iResolution");
const iTimeLocation = gl.getUniformLocation(program, "iTime");
const iMouseLocation = gl.getUniformLocation(program, "iMouse");
const iZoomLocation = gl.getUniformLocation(program, "iZoom");
const iShaderIndexLocation = gl.getUniformLocation(program, "iShaderIndex");

const shaderSelect = document.getElementById("shaderSelect");
let shaderIndex = Number(shaderSelect?.value || 0);
if (shaderSelect) {
  shaderSelect.addEventListener("change", (event) => {
    shaderIndex = Number(event.target.value);
  });
}

let mouseX = 0;
let mouseY = 0;
let mouseDown = false;
let clickX = 0;
let clickY = 0;

function updateMouse(event) {
  const rect = canvas.getBoundingClientRect();
  mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
  mouseY = (rect.height - (event.clientY - rect.top)) * (canvas.height / rect.height);
}

canvas.addEventListener("mousemove", (event) => {
  updateMouse(event);
});

canvas.addEventListener("mousedown", (event) => {
  mouseDown = true;
  updateMouse(event);
  clickX = mouseX;
  clickY = mouseY;
});

window.addEventListener("mouseup", () => {
  mouseDown = false;
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.floor(canvas.clientWidth * dpr);
  const height = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  }
}

let startTime = performance.now();

function render(now) {
  resize();
  const time = (now - startTime) * 0.001;
  gl.uniform3f(iResolutionLocation, canvas.width, canvas.height, 1.0);
  gl.uniform1f(iTimeLocation, time);
  gl.uniform1f(iZoomLocation, 1.4);
  gl.uniform1i(iShaderIndexLocation, shaderIndex);
  if (mouseDown) {
    gl.uniform4f(iMouseLocation, mouseX, mouseY, clickX, clickY);
  } else {
    gl.uniform4f(iMouseLocation, mouseX, mouseY, 0.0, 0.0);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  requestAnimationFrame(render);
}

resize();
requestAnimationFrame(render);
