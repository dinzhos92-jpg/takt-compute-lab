// TAKT M-01. Deterministic offline orthographic product renderer.
// Each assembly is depth-buffered at twice the final native scale. A fixed studio
// environment and subpixel reconstruction prevent temporal shimmer in the fins.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

constexpr float PI=3.14159265359f;
struct V {
  float x,y,z;
  V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
  V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
  V operator*(float k)const{return {x*k,y*k,z*k};}
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V norm(V a){return a*(1.f/std::max(.000001f,std::sqrt(dot(a,a))));}
float sat(float a){return std::clamp(a,0.f,1.f);}
float mix(float a,float b,float f){return a+(b-a)*f;}
float ease(float t,float a,float b){float x=sat((t-a)/(b-a));return x*x*x*(10+x*(-15+6*x));}
const V E=norm({.54f,.53f,.74f}),R=norm({E.z,0,-E.x}),
        U=norm({-E.y*R.z*-1, std::hypot(E.x,E.z),-E.y*R.x});
struct Mat {V col;float metal,rough;bool brushing;};
const Mat silver={{.6,.64,.67},.95,.23,true}, bright={{.74,.77,.79},.91,.2,true},
  alloy={{.31,.33,.35},.82,.28,true},graphite={{.095,.109,.12},.75,.28,true},
  fin={{.21,.225,.23},.85,.27,true},pcb={{.072,.087,.083},.28,.4,false},
  plastic={{.055,.057,.061},.28,.39,false},gold={{.79,.46,.18},.89,.26,true},
  solder={{.49,.53,.51},.85,.29,false},ink={{.36,.39,.37},.28,.39,false},
  red={{.73,.045,.038},.62,.20,false},redline={{.96,.097,.066},.48,.21,false},
  copper={{.58,.29,.14},.83,.25,true},black={{.029,.034,.038},.42,.31,false};
struct Vertex{V p,n;};
struct Tri{Vertex a,b,c;Mat m;};
using Mesh=std::vector<Tri>;
void quad(Mesh& m,Vertex a,Vertex b,Vertex c,Vertex d,Mat mat){m.push_back({a,b,c,mat});m.push_back({a,c,d,mat});}
struct Rim {float x,z,nx,nz;};
std::vector<Rim> rounded(float x,float z,float w,float d,float rad){
  rad=std::min(rad,std::min(w,d)*.48f);std::vector<Rim> p;
  for(int i=0;i<4;i++){float xx=x+(i==0||i==3?1:-1)*(w/2-rad);
    float zz=z+(i<=1?1:-1)*(d/2-rad);
    for(int j=0;j<=6;j++){float ang=(i*PI*.5f)+j*PI/12;
      float nx=std::cos(ang),nz=std::sin(ang);p.push_back({xx+rad*nx,zz+rad*nz,nx,nz});}}
  return p;
}
void extrude(Mesh& m,const std::vector<Rim>& ring,float cx,float cz,float y,float h,float bevel,Mat mat){
  float b=std::min(bevel,h*.45f);const int count=(int)ring.size();
  const float heights[]={y,y+b,y+h-b,y+h};
  const float insets[]={b,0,0,b},ny[]={-.82f,-.25f,.25f,.82f};
  auto v=[&](int k,int i){auto p=ring[i%count];return Vertex{{p.x-insets[k]*p.nx,heights[k],p.z-insets[k]*p.nz},norm({p.nx,ny[k]/std::sqrt(1-ny[k]*ny[k]),p.nz})};};
  for(int i=0;i<count;i++){
    for(int k=0;k<3;k++)quad(m,v(k,i),v(k,i+1),v(k+1,i+1),v(k+1,i),mat);
    auto a=v(3,i),b2=v(3,i+1);a.n=b2.n={0,1,0};
    m.push_back({{{cx,y+h,cz},{0,1,0}},a,b2,mat});
    a=v(0,i);b2=v(0,i+1);a.n=b2.n={0,-1,0};
    m.push_back({{{cx,y,cz},{0,-1,0}},a,b2,mat});
  }
}
void box(Mesh& m,float x,float z,float w,float d,float y,float h,float rad,Mat mat,float bevel=.014){
  extrude(m,rounded(x,z,w,d,rad),x,z,y,h,bevel,mat);
}
void cyl(Mesh& m,float x,float z,float r,float y,float h,Mat mat,int sides=18,float bevel=.008){
  std::vector<Rim> p;for(int j=0;j<sides;j++){float a=2*PI*j/sides,nx=std::cos(a),nz=std::sin(a);p.push_back({x+r*nx,z+r*nz,nx,nz});}
  extrude(m,p,x,z,y,h,bevel,mat);
}
void track(Mesh& m,float x,float z,float xx,float zz,float y,float width,Mat mat){
  float dx=xx-x,dz=zz-z,l=std::hypot(dx,dz);if(l<1e-7f)return;
  float a=-dz/l*width*.5f,b=dx/l*width*.5f;V n={0,1,0};
  quad(m,{{x+a,y,z+b},n},{{xx+a,y,zz+b},n},{{xx-a,y,zz-b},n},{{x-a,y,z-b},n},mat);
}
void dotpad(Mesh&m,float x,float z,float y,float size){
  cyl(m,x,z,size,y,.006,gold,14,.0015);cyl(m,x,z,size*.53f,y+.006,.0014,black,13,.0003);
}
void brand(Mesh&m,float x,float z,float y,float s,Mat mat){
  // Four narrow, staggered bars echo the interface's TAKT mark.
  for(int i=0;i<4;i++){float zz=z+(i==0?.04f:i==1?0.f:i==2?.018f:.036f)*s;
    box(m,x+i*.063f*s,zz,.042f*s,(i==1?.21f:i==2?.165f:.12f)*s,y,.002,.002,mat,.0005);}
}
constexpr int groups=6;
std::array<Mesh,groups> model(){
  std::array<Mesh,groups> mm;Mesh& base=mm[0];Mesh& pins=mm[1];Mesh& board=mm[2];Mesh& carrier=mm[3];Mesh& cooler=mm[4];Mesh& bolts=mm[5];
  const float w=3.33,d=2.63;
  box(base,0,0,w,d,0,.22,.16,silver,.045);
  box(base,0,0,w-.035,d-.035,.205,.039,.15,bright,.012);
  box(base,0,0,w-.32,d-.30,.244,.014,.10,graphite,.003);
  for(int i=0;i<30;i++)box(base,-1.37+i*.094,0,.055,2.13,.258,.039,.022,alloy,.010);
  for(float x:{-1.44f,1.44f})for(float z:{-1.10f,1.10f}){
    cyl(base,x,z,.124,.237,.074,bright);cyl(base,x,z,.076,.309,.004,black);
  }
  for(int i=0;i<8;i++)box(base,-.36f+i*.10f,1.316,.055,.003,.092,.014,.001,graphite,.0005);
  // Compression contact block: individual copper lands, gold-plated pins and chamfered shoulders.
  box(pins,0,0,3.04,2.40,0,.065,.12,copper,.018);
  box(pins,0,0,2.93,2.30,.060,.027,.10,graphite,.006);
  for(int i=0;i<33;i++)for(int j=0;j<26;j++){
    float x=-1.34+i*.084,z=-1.025+j*.082;
    if(std::abs(x)>1.21&&std::abs(z)>.90)continue;
    cyl(pins,x,z,.015,.086,.21,gold,7,.006);
  }
  for(float x:{-1.36f,1.36f})for(float z:{-1.02f,1.02f})dotpad(pins,x,z,.067,.065);
  // Board: peripheral memory ICs, solder fillets, decoupling capacitors, traces, silkscreen and vias.
  box(board,0,0,3.18,2.51,0,.084,.105,pcb,.011);
  box(board,0,0,1.46,1.10,.086,.07,.042,black,.012);
  box(board,0,0,1.22,.91,.156,.118,.055,bright,.028);
  brand(board,-.12,.005,.275,.85,alloy);
  for(int side:{-1,1}){
    for(int j=0;j<3;j++){
      float x=side*1.126f,z=-.67f+j*.63f;
      box(board,x,z,.43,.39,.09,.081,.023,plastic,.012);
      track(board,x-.132,z+.11,x+.051,z+.11,.173,.011,ink);
      track(board,x-.132,z+.077,x-.012,z+.077,.173,.007,ink);
      cyl(board,x+.136,z-.114,.016,.172,.004,ink,10,.001);
      for(int k=0;k<9;k++)for(int e:{-1,1})box(board,x+e*.223f,z-.147f+k*.0368f,.032,.012,.095,.027,.002,solder,.002);
    }
    for(int k=0;k<18;k++){
      float x=-.82f+k*.091f,z=side*.91f;
      box(board,x,z,.048,.14,.086,.055,.009,gold,.005);
      for(int e:{-1,1})box(board,x,z+e*.056f,.053,.033,.088,.057,.008,solder,.006);
      float elbow=side*(.60f+.012f*(k%4));float inner=x*.72f;
      track(board,x,z*.89f,x,elbow,.088,.009,alloy);
      track(board,x,elbow,inner,elbow-side*std::abs(x-inner),.088,.008,alloy);
    }
    for(int i=0;i<13;i++)dotpad(board,-.69f+i*.105f,side*1.115f,.086,.018);
  }
  for(float x:{-1.395f,1.395f})for(float z:{-1.065f,1.065f})dotpad(board,x,z,.085,.083);
  // The red retaining frame has open space through the centre and black die-contact insert.
  for(int side:{-1,1}){
    box(carrier,0,side*1.07,3.15,.34,0,.155,.095,red,.023);
    box(carrier,side*1.413,0,.32,2.23,0,.155,.095,red,.023);
    box(carrier,0,side*1.234,2.80,.012,.078,.021,.004,redline,.006);
    box(carrier,0,side*.515,1.43,.16,.048,.10,.043,red,.014);
    box(carrier,side*.7,0,.13,.99,.048,.10,.035,red,.012);
    for(int j=-1;j<=1;j++)box(carrier,j*.56,side*.78,.10,.39,.066,.075,.024,red,.011);
  }
  for(float x:{-1.40f,1.40f})for(float z:{-1.06f,1.06f}){
    cyl(carrier,x,z,.102,.153,.018,alloy);cyl(carrier,x,z,.060,.171,.002,black);
  }
  // Copper cold plate, black-anodized spreader, variable-profile extruded fins.
  box(cooler,0,0,1.26,.97,-.145,.164,.065,copper,.012);
  box(cooler,0,0,3.29,2.59,.004,.17,.145,graphite,.032);
  box(cooler,0,0,3.18,2.48,.168,.025,.111,black,.008);
  for(int i=0;i<32;i++){
    float x=-1.47f+i*(2.94f/31.f),dpt=std::abs(x)>1.29f?1.88f:2.37f;
    box(cooler,x,0,.050,dpt,.19,.247,.024,fin,.014);
  }
  for(float x:{-1.39f,1.39f})for(float z:{-1.065f,1.065f}){
    cyl(cooler,x,z,.120,.186,.044,alloy);cyl(cooler,x,z,.079,.229,.002,black);
    cyl(bolts,x,z,.044,-.181,.181,alloy,16,.004);cyl(bolts,x,z,.091,0,.040,bright,28,.010);
    cyl(bolts,x,z,.045,.0385,.0035,black,6,.001);
    cyl(bolts,x,z,.017,.0422,.0012,alloy,6,.0004);
  }
  return mm;
}

constexpr int AW=1192,AH=728,SS=2,W=1920,H=1080;
constexpr float scale=258;
const V light=norm({-.58f,1.24f,.72f}),lightR=norm({light.z,0,-light.x}),
        lightU=norm({light.y*lightR.z,std::hypot(light.x,light.z),-light.y*lightR.x});
struct Proj {float x,y,z;};
Proj project(V p,V r,V u,V e,float scl,float ox,float oy){return {ox+dot(p,r)*scl,oy-dot(p,u)*scl,dot(p,e)};}
struct Pix {unsigned char r,g,b,a;};
struct Sprite{std::vector<Pix> pix;std::vector<float> depth;};
template<class Fn> void samples(Proj a,Proj b,Proj c,int width,int height,Fn fn){
  float det=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(std::fabs(det)<.00001f)return;
  float inv=1/det;
  int minX=std::max(0,(int)std::floor(std::min({a.x,b.x,c.x}))),maxX=std::min(width-1,(int)std::ceil(std::max({a.x,b.x,c.x})));
  int minY=std::max(0,(int)std::floor(std::min({a.y,b.y,c.y}))),maxY=std::min(height-1,(int)std::ceil(std::max({a.y,b.y,c.y})));
  for(int y=minY;y<=maxY;y++){
    float by=y+.5f-a.y,bx=minX+.5f-a.x;
    float u=(bx*(c.y-a.y)-(c.x-a.x)*by)*inv,v=((b.x-a.x)*by-bx*(b.y-a.y))*inv;
    float du=(c.y-a.y)*inv,dv=-(b.y-a.y)*inv;
    for(int x=minX;x<=maxX;x++,u+=du,v+=dv)if(u>=-0.00002f&&v>=-0.00002f&&u+v<=1.00002f)fn(y*width+x,u,v);
  }
}
// Synthetic studio light rig: two rectangular softboxes reflected in the metal,
// a warm floor bounce and a narrow cool rim. Materials have individual roughness.
V radiance(V n,V p,Mat m,float visibility){
  float nl=sat(dot(n,light)),ne=sat(dot(n,E));
  V refl=n*(2*dot(n,E))-E;
  float r=m.rough,upper=sat((refl.y+.62f)*.69f);
  float ceiling=.025f+.27f*upper;
  float verticalStrip=std::exp(-std::pow((refl.x+.70f+p.z*.14f)/(.095f+r*.23f),2.f))*sat((refl.y+.81f)*1.9f);
  float sweep=std::exp(-std::pow((refl.x+.30f*refl.z-.14f+p.x*.16f+p.z*.055f)/(.25f+r*.32f),2.f))*sat((refl.y+.64f)*2.f);
  float rim=std::exp(-std::pow((refl.z+.79f+p.x*.12f)/(.095f+r*.32f),2.f));
  float gloss=std::pow(sat(dot(n,norm(light+E))),1.f/(.018f+r*r*.32f));
  float env=ceiling+verticalStrip*2.7f+sweep*1.23f+rim*1.94f;
  float diffuse=(.15f+.10f*sat(n.y)+.76f*nl*visibility)*(1-.53f*m.metal);
  float metallic=env*m.metal*(.56f+.44f*visibility);
  float fres=.025f+.28f*std::pow(1-ne,4.f);
  float brush=m.brushing?1+.008f*std::sin(p.z*1614+p.x*26):1;
  V c=m.col*((diffuse+metallic)*brush);
  c=c+V{1.00f,.985f,.95f}*((.07f+.36f*m.metal)*gloss*visibility+fres*env*.32f);
  float edge=.041f*std::pow(1-ne,2.f)+.12f*rim*sat((n.y+.28f)*2.f);
  c=c+V{.62f,.83f,1.f}*(m.metal*edge);
  const bool warm=m.col.x>m.col.z*1.9f&&m.col.y>m.col.x*.43f;
  if(warm)c=c+V{1.0f,.51f,.22f}*(.14f*verticalStrip+.08f*gloss);
  return c;
}
unsigned char channel(float v){return (unsigned char)std::clamp(264.f*std::pow(std::max(0.f,v/(v+.64f)),.80f)+.5f,0.f,255.f);}
Sprite render(const Mesh& mesh){
  constexpr int sw=1024,sh=930;constexpr float ls=216;
  std::vector<float> shadow(sw*sh,-100);
  auto shadowProject=[](V v){return project(v,lightR,lightU,light,ls,sw*.5f,sh*.53f);};
  for(const Tri& t: mesh){
    Proj a=shadowProject(t.a.p),b=shadowProject(t.b.p),c=shadowProject(t.c.p);
    samples(a,b,c,sw,sh,[&](int i,float u,float v){shadow[i]=std::max(shadow[i],a.z+u*(b.z-a.z)+v*(c.z-a.z));});
  }
  constexpr int w=AW*SS,h=AH*SS;
  std::vector<float> depth(w*h,-100);std::vector<Pix> buf(w*h);
  for(const Tri& t:mesh){
    auto proj=[](V v){return project(v,R,U,E,scale*SS,w*.5f,h*.54f);};
    Proj a=proj(t.a.p),b=proj(t.b.p),c=proj(t.c.p);
    samples(a,b,c,w,h,[&](int i,float u,float v){
      float z=a.z+(b.z-a.z)*u+(c.z-a.z)*v;if(z<depth[i])return;depth[i]=z;
      V p=t.a.p+(t.b.p-t.a.p)*u+(t.c.p-t.a.p)*v,n=norm(t.a.n+(t.b.n-t.a.n)*u+(t.c.n-t.a.n)*v);
      Proj s=shadowProject(p);float vis=0;
      for(int k=0;k<9;k++){int xx=(int)s.x+(k%3-1)*2,yy=(int)s.y+(k/3-1)*2;
        vis+=xx<0||xx>=sw||yy<0||yy>=sh||shadow[yy*sw+xx]<=s.z+.018f?.111111f:0;}
      V color=radiance(n,p,t.m,.18f+.82f*vis);
      buf[i]={channel(color.x),channel(color.y),channel(color.z),255};
    });
  }
  Sprite result;result.pix.resize(AW*AH);result.depth.resize(AW*AH,-100);
  for(int y=0;y<AH;y++)for(int x=0;x<AW;x++){
    int rr=0,gg=0,bb=0,n=0;float depthSum=0;
    for(int yy=0;yy<SS;yy++)for(int xx=0;xx<SS;xx++){
      int j=(y*SS+yy)*w+x*SS+xx;Pix p=buf[j];if(!p.a)continue;
      // Short-range screen-space crevice occlusion across adjacent fins and pins.
      int covered=0;
      for(int off=0;off<8;off++){
        const int dx[]={4,-4,0,0,9,-9,7,-7};const int dy[]={0,0,4,-4,6,6,-9,-9};
        int sx=x*SS+xx+dx[off],sy=y*SS+yy+dy[off];
        if(sx>=0&&sx<w&&sy>=0&&sy<h){float delta=depth[sy*w+sx]-depth[j];if(delta>.035&&delta<.46)covered++;}
      }
      float ao=1-.035f*covered;
      depthSum+=depth[j];rr+=int(p.r*ao);gg+=int(p.g*ao);bb+=int(p.b*ao);n++;
    }
    if(n)result.depth[y*AW+x]=depthSum/n;
    result.pix[y*AW+x]={(unsigned char)(rr/(SS*SS)),(unsigned char)(gg/(SS*SS)),(unsigned char)(bb/(SS*SS)),(unsigned char)(255*n/(SS*SS))};
  }return result;
}
struct Pose{float x,y,z;};
struct Scene{
  std::array<Sprite,groups> sprites;std::vector<float> sceneDepth=std::vector<float>(W*H);std::array<float,4097> bell;std::vector<unsigned char> bg=std::vector<unsigned char>(W*H*3);
  Scene(){
    for(int i=0;i<=4096;i++)bell[i]=std::exp(-i/256.f);
    auto meshes=model();for(int i=0;i<groups;i++){sprites[i]=render(meshes[i]);std::fprintf(stderr,"layer %d: %zu triangles\n",i,meshes[i].size());}
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
      float nx=(x-W*.48f)/W,ny=(y-H*.43f)/H;
      float light=.88f-.59f*(nx*nx+.54f*ny*ny)-.072f*nx-.032f*ny;
      float fine=std::sin(x*12.9898f+y*4.1414f)*43758.545f;fine=(fine-std::floor(fine))*.70f;
      int i=(y*W+x)*3;bg[i]=std::clamp(int(243*light+6+fine),0,255);
      bg[i+1]=std::clamp(int(240*light+8+fine),0,255);bg[i+2]=std::clamp(int(233*light+13+fine),0,255);
    }
  }
  std::array<Pose,groups> pose(float t){
    float pin=ease(t,1.05,3.42),pc=ease(t,2.50,5.02),c=ease(t,4.63,7.32),h=ease(t,7.08,9.68),s=ease(t,9.36,10.76);
    return {{{0,0,0},{-.075f*(1-pin),mix(.68f,.292f,pin),.025f*(1-pin)},
      {.11f*(1-pc),mix(1.46f,.600f,pc),-.055f*(1-pc)},
      {-.09f*(1-c),mix(2.13f,.851f,c),.070f*(1-c)},
      {.048f*(1-h),mix(2.92f,1.02f,h),-.04f*(1-h)},
      {.048f*(1-h),mix(2.92f,1.02f,h)+.23f+.28f*(1-s),-.04f*(1-h)}}};
  }
  void compose(float t,std::vector<unsigned char>& out){
    auto poses=pose(t);out=bg;
    const float filmScale=184+52*ease(t,6.85f,11.1f);
    const float unit=filmScale/scale;
    const float crown=std::max(poses[5].y+.045f,poses[4].y+.44f);
    const float cx=960,cy=H*.5f+crown*U.y*filmScale*.5f;
    // Continuous shadow over the whole cyclorama. The Gaussian has no visible crop boundary.
    auto gaussian=[&](float q){float v=std::min(q*256.f,4095.9f);int i=(int)v;return mix(bell[i],bell[i+1],v-i);};
    float floorY=cy+.14f*filmScale,fscale=filmScale/215.f;
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
      float dx=(x-cx-40*fscale)/(391*fscale),dy=(y-floorY-10*fscale)/(100*fscale),sk=dx-.37f*dy;
      float occ=.32f*gaussian(1.38f*(sk*sk+dy*dy));
      float dx2=(x-cx-74*fscale)/(463*fscale),dy2=(y-floorY-16*fscale)/(148*fscale);
      occ+=.115f*gaussian(1.2f*(dx2*dx2+dy2*dy2));
      auto* p=&out[(y*W+x)*3];for(int j=0;j<3;j++)p[j]=(unsigned char)(p[j]*(1-occ));
    }
    std::fill(sceneDepth.begin(),sceneDepth.end(),-100.f);
    for(int g=0;g<groups;g++){
      auto tr=poses[g];V offset={tr.x,tr.y,tr.z};
      const float dz=dot(offset,E);
      float ox=cx+dot(offset,R)*filmScale-AW*.5f*unit,oy=cy-dot(offset,U)*filmScale-AH*.54f*unit;
      int xa=std::max(0,int(std::ceil(ox))),xb=std::min(W,int(ox+(AW-1)*unit)),
          ya=std::max(0,int(std::ceil(oy))),yb=std::min(H,int(oy+(AH-1)*unit));
      const auto& p=sprites[g].pix;
      const auto& dp=sprites[g].depth;
      // With physical spacing reduced, upper components cast progressively stronger contact shade.
      float dark=1;
      if(g<4){float gap=poses[g+1].y-poses[g].y;dark=.79f+.21f*sat((gap-.17f)/.60f);}
      for(int y=ya;y<yb;y++) {
        auto* dest=&out[(y*W+xa)*3];float* zbuf=&sceneDepth[y*W+xa];
        float sy=(y-oy)/unit;int yy=(int)sy,fy=int((sy-yy)*256);
        const int fixedStep=int(65536/unit+.5f);
        int sx=int((xa-ox)*65536/unit+.5f);
        for(int x=xa;x<xb;x++,dest+=3,zbuf++,sx+=fixedStep){
          int xx=sx>>16,fx=(sx>>8)&255;const int j=yy*AW+xx;
          const Pix a=p[j],b=p[j+1],c=p[j+AW],d=p[j+AW+1];
          if(!(a.a|b.a|c.a|d.a))continue;
          int nearest=(fx>=128?1:0)+(fy>=128?AW:0);
          float localZ=dp[j+nearest];
          if(localZ<-50)localZ=std::max({dp[j],dp[j+1],dp[j+AW],dp[j+AW+1]});
          const float z=localZ+dz;if(z<*zbuf-.004f)continue;
          const int weights[4]={(256-fx)*(256-fy),fx*(256-fy),(256-fx)*fy,fx*fy};
          int al=(a.a*weights[0]+b.a*weights[1]+c.a*weights[2]+d.a*weights[3])>>16;
          if(al>127)*zbuf=z;
          int rr=(a.r*weights[0]+b.r*weights[1]+c.r*weights[2]+d.r*weights[3])>>16;
          int gg=(a.g*weights[0]+b.g*weights[1]+c.g*weights[2]+d.g*weights[3])>>16;
          int bb=(a.b*weights[0]+b.b*weights[1]+c.b*weights[2]+d.b*weights[3])>>16;
          dest[0]=std::min(255,int(rr*dark)+dest[0]*(255-al)/255);
          dest[1]=std::min(255,int(gg*dark)+dest[1]*(255-al)/255);
          dest[2]=std::min(255,int(bb*dark)+dest[2]*(255-al)/255);
        }
      }
    }
  }
};
int main(int argc,char** argv){
  if(argc<2){std::fprintf(stderr,"usage: render movie | still [seconds]\n");return 1;}
  Scene scene;std::vector<unsigned char> out;
  if(std::strcmp(argv[1],"still")==0){float t=argc>2?std::atof(argv[2]):0;scene.compose(t,out);
    std::printf("P6\n%d %d\n255\n",W,H);std::fwrite(out.data(),1,out.size(),stdout);return 0;}
  for(int frame=0;frame<360;frame++){scene.compose(frame/30.f,out);if(std::fwrite(out.data(),1,out.size(),stdout)!=out.size())return 2;}
  return 0;
}
