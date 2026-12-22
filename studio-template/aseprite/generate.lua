-- Build an editable actor from an isolated character or an ordered turnaround.
-- All poses are constructed on the final pixel grid. Feet use the same pivot.
local pc = app.pixelColor
local floor, min, max, abs = math.floor, math.min, math.max, math.abs
local function round(x) return floor(x+.5) end
local function rgb(r,g,b) return pc.rgba(min(255,max(0,round(r))),min(255,max(0,round(g))),min(255,max(0,round(b))),255) end
local function value(s)
  if not s or #s~=6 then return end
  return rgb(tonumber(s:sub(1,2),16),tonumber(s:sub(3,4),16),tonumber(s:sub(5,6),16))
end
local function components(c) return pc.rgbaR(c),pc.rgbaG(c),pc.rgbaB(c) end
local function tint(c,f)
  local r,g,b=components(c)
  local white=max(0,f-1)*115
  return rgb(r*min(f,1)+white,g*min(f,1)+white,b*min(f,1)+white)
end
local function ink(c)
  local r,g,b=components(c)
  return max(r,g,b)<49
end
local function crimson(c)
  local r,g,b=components(c)
  return r>g*1.7 and r>b*1.22 and g<95 and b<132 and r>58
end
local function navy(c)
  local r,g,b=components(c)
  return b>r*1.25 and b>g*1.16 and b>=42
end
-- Deliberately short ramps for the Hotaru costume and skin. Imported
-- turnarounds retain their own colours rather than inheriting this palette.
local palette={}
for code in string.gmatch([[
100e1a 21141c 29152d 431e2b 4b2725 733b2d b46341 e39665 ffb488 ffd1a1 ffe6c9
17152f 201f48 31305e 46447b 6866a6 9295d4 b8bdf6
580c24 851228 ac1125 d52331 f33b3d ff7b58
62361c 864927 b56c33 e3a254 ffce78 ffe3a2 fff3d8
321934 52213b 762944 a44760 ee9d8f
514854 736576 978699 b6aabd d9ced9 ecedf4 fffdf6
]],"%x%x%x%x%x%x") do table.insert(palette,value(code)) end
local cache={}
local function nearest(c)
  if cache[c] then return cache[c] end
  local r,g,b=components(c)
  local match,dist=nil,1000000
  for _,p in ipairs(palette) do
    local pr,pg,pb=components(p)
    local d=(pr-r)^2+(pg-g)^2+(pb-b)^2
    if d<dist then match=p dist=d end
  end
  cache[c]=match
  return match
end

local function sample(source,left,top,right,bottom,inside)
  local sr,sg,sb,n,total=0,0,0,0,0
  -- A bounded sample grid keeps a single large illustration practical.
  local dx,dy=max(1,(right-left)//6),max(1,(bottom-top)//6)
  for y=top,bottom,dy do for x=left,right,dx do
    local c=source:getPixel(x,y)
    total=total+1
    if inside(c) then
      local r,g,b=components(c)
      sr,sg,sb,n=sr+r,sg+g,sb+b,n+1
    end
  end end
  if n<total*.48 or n==0 then return 0 end
  -- Snap small colour variations without flattening specular highlights.
  local function ramp(x) return round(x/n/14)*14 end
  return rgb(ramp(sr),ramp(sg),ramp(sb))
end
local function extract(src,cell,cells,target)
  local left=floor(cell*src.width/cells)
  local right=floor((cell+1)*src.width/cells)-1
  local w,h=right-left+1,src.height
  local corner=src:getPixel(left,0)
  local cr,cg,cb=components(corner)
  local hasAlpha=pc.rgbaA(corner)<128
  local function inside(c)
    if pc.rgbaA(c)<128 then return false end
    if hasAlpha then return true end
    local r,g,b=components(c)
    return (r-cr)^2+(g-cg)^2+(b-cb)^2>42^2
  end
  -- Column and row occupancy ignore isolated specks outside the silhouette.
  local rows,cols={},{}
  for pt in src:pixels(Rectangle(left,0,w,h)) do
    if inside(pt()) then
      cols[pt.x]=(cols[pt.x] or 0)+1
      rows[pt.y]=(rows[pt.y] or 0)+1
    end
  end
  local x0,x1,y0,y1=right,left,src.height-1,0
  for x,n in pairs(cols) do if n>=max(1,h//150) then x0=min(x,x0) x1=max(x,x1) end end
  for y,n in pairs(rows) do if n>=max(1,w//120) then y0=min(y,y0) y1=max(y,y1) end end
  assert(x1-x0>=6 and y1-y0>=15,"SUBJECT: Empty or too small a pose in column "..(cell+1))
  assert(hasAlpha or x1-x0<w*.95 and y1-y0<h*.99,"BACKGROUND: Use transparent or flat-colour art.")
  local unit=max((y1-y0+1)/target,(x1-x0+1)/56)
  local width,height=round((x1-x0+1)/unit),round((y1-y0+1)/unit)
  assert(height>30,"SUBJECT: Expected a standing character.")
  local sum,feet=0,0
  for y=y1-round(unit*5),y1 do
    for x=x0,x1 do if inside(src:getPixel(x,y)) then sum=sum+x feet=feet+1 end end
  end
  local anchor=feet>0 and (sum/feet-x0)/unit or width/2
  local offset=min(62-width,max(2,round(32-anchor)))
  local img=Image(64,64,ColorMode.RGB)
  for y=0,height-1 do for x=0,width-1 do
    local l=x0+floor(x*unit)
    local t=y0+floor(y*unit)
    local r=min(x1,max(l,x0+floor((x+1)*unit)-1))
    local b=min(y1,max(t,y0+floor((y+1)*unit)-1))
    local v=sample(src,l,t,r,b,inside)
    if v~=0 then img:drawPixel(offset+x,62-height+y,v) end
  end end
  -- Remove disconnected single pixels. Reinforce the dark exterior contour.
  local function read(x,y)
    if x<0 or x>=64 or y<0 or y>=64 then return 0 end
    return img:getPixel(x,y)
  end
  local clean=Image(64,64,ColorMode.RGB)
  for pt in img:pixels() do
    local x,y,c=pt.x,pt.y,pt()
    if c~=0 then
      local n=0
      if read(x-1,y)~=0 then n=n+1 end
      if read(x+1,y)~=0 then n=n+1 end
      if read(x,y-1)~=0 then n=n+1 end
      if read(x,y+1)~=0 then n=n+1 end
      if n>=1 then
        if n<4 and not ink(c) then c=tint(c,.5) end
        clean:drawPixel(x,y,c)
      end
    end
  end
  return clean
end

local function paint(img,x,y,w,h,color)
  for yy=y,y+h-1 do for xx=x,x+w-1 do
    if xx>=0 and xx<64 and yy>=0 and yy<64 then img:drawPixel(xx,yy,color) end
  end end
end
local function line(img,x1,y1,x2,y2,width,c)
  local n=max(1,max(abs(x2-x1),abs(y2-y1)))
  for k=0,n do
    paint(img,round(x1+(x2-x1)*k/n)-width//2,round(y1+(y2-y1)*k/n),width,1,c)
  end
end
local function boot(img,hip,knee,ankle,heel,side,shade,back)
  local border=rgb(20,13,25)
  local leather=tint(rgb(112,60,34),shade)
  local shadow=tint(rgb(66,36,30),shade)
  local piping=tint(rgb(186,115,63),shade)
  local linen=tint(rgb(224,203,170),shade)
  local foot=side and 2 or 0
  line(img,hip,47,knee,52,6,border)
  line(img,hip,48,knee,52,4,linen)
  line(img,knee,52,ankle,heel-2,6,border)
  line(img,knee,53,ankle,heel-2,4,leather)
  line(img,knee-1,55,ankle-1,heel-2,2,shadow)
  paint(img,knee-3,53,6,2,border)
  paint(img,knee-2,53,4,1,piping)
  paint(img,ankle-3,heel-3,6+foot,4,border)
  paint(img,ankle-2,heel-3,4+foot,3,leather)
  paint(img,ankle-2,heel-1,4+foot,1,shadow)
  if not back then paint(img,ankle+foot-1,heel-3,3,1,piping) end
end
local function stride(img,i,side,back)
  -- Contact, recoil, passing, high point. Opposite limb is four beats behind.
  local swing={5,4,1,-3,-5,-4,0,4}
  local lift={0,0,0,0,1,4,5,2}
  local knee={3,2,0,-1,-2,0,3,4}
  local function one(near)
    local j=(i+(near and 0 or 4))%8+1
    local hip=32+(near and -3 or 3)
    local shin=side and 32+knee[j] or hip
    local ankle=side and 32+swing[j] or hip
    local sole=61-lift[j]-(not side and (back and swing[j]>1 or not back and swing[j]<-1) and 1 or 0)
    boot(img,hip,shin,ankle,sole,side,near and 1 or .74,back)
  end
  one(false) one(true)
end

local function lantern(img,x,y,i)
  local edge=rgb(34,20,28)
  local metal=rgb(166,92,40)
  local glow=rgb(255,177+round(27*math.sin(i*math.pi/4)),57)
  paint(img,x-1,y-3,3,1,edge)
  paint(img,x-2,y-2,1,3,metal) paint(img,x+2,y-2,1,3,metal)
  paint(img,x-3,y,7,8,edge)
  paint(img,x-2,y+1,5,6,glow)
  paint(img,x-1,y+2,3,4,rgb(255,248,154))
  paint(img,x-3,y,7,1,metal) paint(img,x-3,y+7,7,1,metal)
  paint(img,x-1,y+8,3,1,edge)
end

local function pose(base,slot,face,walk,carry,i,accent,cloth,original)
  local npc=slot=="keeper"
  local east=face==0 or face==2
  local back=face==3
  local bob=walk and ({0,1,0,-1,0,1,0,-1})[i+1] or (i>=2 and i<=4 and -1 or 0)
  local layers={}
  for j=1,6 do layers[j]=Image(64,64,ColorMode.RGB) end
  if walk then stride(layers[1],i,east,back) end
  -- Keep the body on a fixed grid, with independent clean cels for the head,
  -- scarf and satchel. The eye and lower limb poses are redrawn, not scaled.
  local eyelids={}
  for pt in base:pixels() do
    local x,y,v=pt.x,pt.y,pt()
    if v~=0 then
      local xx,yy=x,y
      local row=2
      if npc then
        if y>=56 then row=1
        elseif y<30 then row=(y<=16 or x<=24 and crimson(v)) and 6 or 3
        elseif x<=26 or x>=38 then row=4
        elseif y>=38 then row=5 end
      elseif y>=50 then row=1
      elseif y<(npc and 31 or 26) then row=3
      elseif not npc and y<40 and crimson(v) then row=4
      elseif (not npc and y>=39 and y<=49 and ((east and x<32) or (back and x>=34))) or (npc and y>=38 and y<=52) then row=5
      end
      if row~=1 and (not npc or y<47) then yy=y+bob end
      if not (row==1 and walk) then
        local color=v
        local r,g,b=components(v)
        if accent and crimson(v) and (npc or y>=24) then color=tint(accent,max(.31,r/175)) end
        if cloth and navy(v) and y>=26 and y<=51 then color=tint(cloth,max(.3,b/90)) end
        if original and color==v then color=nearest(v) end
        if not original and not walk and not back and i==6 and row==3 and ink(v) and y>=(npc and 23 or 19) and y<=(npc and 28 or 23) then
          local function skinAt(px)
            if px<0 or px>63 then return false end
            local a,b,c=components(base:getPixel(px,y))
            return a>171 and b>89 and a>b and b>c
          end
          if (skinAt(x-1) or skinAt(x-2) or skinAt(x-3)) and (skinAt(x+1) or skinAt(x+2) or skinAt(x+3)) then
            color=rgb(250,191,145)
            eyelids[x]=max(y,eyelids[x] or 0)
          end
        end
        layers[row]:drawPixel(xx,yy,color)
        if bob<0 and (npc and y==46 or not npc and y==49) then layers[row]:drawPixel(x,y,color) end
      end
    end
  end
  for x,y in pairs(eyelids) do paint(layers[3],x,y-1,1,1,rgb(47,22,30)) end
  if original then
    local function dot(layer,x,y,w,h,col)
      paint(layers[layer],x,y+bob,w,h,value(col))
    end
    local function eye(x,y)
      if not walk and i==6 then
        dot(3,x-1,y,4,4,"ffd1a1")
        dot(3,x-1,y+2,3,1,"29152d")
        dot(3,x+2,y+1,1,1,"29152d")
      else
        dot(3,x-1,y+1,3,3,"fff3d8")
        dot(3,x-1,y,3,1,"431e2b")
        dot(3,x,y,2,4,"100e1a")
        dot(3,x,y+1,1,1,"fffdf6")
        dot(3,x,y+3,1,1,"31305e")
      end
      dot(3,x-1,y+4,2,1,"ffac83")
    end
    if npc then
      eye(30,22) eye(35,22)
      dot(3,33,27,2,1,"b46341")
      dot(3,30,15,4,1,"fffdf6") dot(3,28,17,2,1,"fffdf6")
      dot(3,25,12,2,1,"fffdf6")
      for _,x in ipairs({29,35}) do
        for _,y in ipairs({49,53}) do
          dot(5,x-1,y,3,1,"fff3d8") dot(5,x,y-1,1,3,"ee9d8f") dot(5,x,y,1,1,"ffe3a2")
        end
      end
    elseif east then
      eye(35,19) dot(3,36,24,2,1,"b46341")
      dot(3,30,12,3,1,"9295d4") dot(3,33,11,1,1,"ecedf4")
      dot(3,35,12,2,1,"6866a6") dot(3,21,11,2,1,"b8bdf6")
      dot(3,24,9,1,2,"f33b3d")
      dot(5,26,43,2,3,"62361c") dot(5,26,43,2,1,"ffce78") dot(5,26,44,1,1,"fff3d8")
    elseif not back then
      eye(29,21) eye(34,21)
      dot(3,31,26,2,1,"b46341")
      dot(3,27,14,2,1,"9295d4") dot(3,33,13,2,1,"b8bdf6") dot(3,37,14,1,1,"9295d4")
      dot(3,29,9,4,1,"d52331")
    else
      dot(3,30,12,4,1,"6866a6") dot(3,33,13,2,1,"9295d4")
    end
    if not npc and (east or face==1) then
      -- Six articulated sections in the unwound tip of the scarf.
      local endX=east and 23 or 21
      local startY=east and 29 or 31
      local clothColor=accent or value("cd172d")
      -- Clear the two source tips before drawing the current wind pose.
      for _,k in ipairs({2,4}) do
        paint(layers[k],0,startY-2+bob,20,11,0)
      end
      for band=0,1 do
        for j=0,9 do
          local x=endX-j+2*band
          local swing=math.sin((i+1)*math.pi/4-j*.43)
          local y=startY+bob+round(swing*j*.17+band*(2.1+j*.31)+j*.095)
          local endPoint=j==9
          paint(layers[4],x,y,1,endPoint and 3 or 4,value("29152d"))
          paint(layers[4],x,y+1,1,1,tint(clothColor,1.09))
          if not endPoint then paint(layers[4],x,y+2,1,1,tint(clothColor,.76)) end
        end
      end
    end
  end
  if carry then
    local grip=east and 39 or (back and 21 or 42)
    local at=grip+({0,1,1,1,0,-1,-1,-1})[i+1]
    if back then lantern(layers[1],at,44+bob,i) else lantern(layers[6],at,44+bob,i) end
  end
  -- Mirror the full pose, including the prop, around the foot pivot.
  if face==2 then for _,layer in ipairs(layers) do layer:flip(FlipType.HORIZONTAL) end end
  return layers
end

return function(src,slot,layout,accent,cloth)
  assert(src.colorMode==ColorMode.RGB,"SOURCE: Use an RGBA image.")
  local npc=slot=="keeper"
  local cells=layout=="hotaru" and 4 or (npc and 1 or 3)
  local keys={}
  if npc then keys[1]=extract(src,cells-1,cells,52)
  else
    assert(src.width/src.height>=1.15,"SUBJECT: Use one row of three views.")
    keys[1]=extract(src,0,cells,56)
    keys[2]=extract(src,1,cells,56)
    keys[3]=keys[1]
    keys[4]=extract(src,2,cells,56)
  end
  local s=Sprite(64,64,ColorMode.RGB)
  local names=npc and {"Sandals","Kimono","Face and eyes","Sleeves","Apron and obi","Bun and hairpin"}
    or {"Footwork","Costume","Face and hair","Scarf","Satchel and trim","Lantern"}
  local layers={}
  for i,name in ipairs(names) do
    layers[i]=i==1 and s.layers[1] or s:newLayer()
    layers[i].name=name
  end
  local modes={"idle","walk","carry-idle","carry-walk"}
  local dirs={"east","south","west","north"}
  local idleMs={230,220,175,180,210,330,85,280}
  local walkMs={98,87,98,107,98,87,98,107}
  local a,b=value(accent),value(cloth)
  app.transaction(function()
    for row=0,(npc and 0 or 15) do
      local face=row%4
      local walking=(row//4)%2==1
      for i=0,7 do
        local frame=row*8+i+1
        if frame>1 then s:newEmptyFrame() end
        s.frames[frame].duration=(walking and walkMs or idleMs)[i+1]/1000
        local cel=pose(keys[face+1],slot,face,walking,row>=8,i,a,b,layout=="hotaru")
        for j,img in ipairs(cel) do
          local bounds=img:shrinkBounds()
          if bounds.width>0 and bounds.height>0 then
            s:newCel(layers[j],frame,Image(img,bounds),Point(bounds.x,bounds.y))
          end
        end
      end
    end
    for row=0,(npc and 0 or 15) do
      s:newTag(row*8+1,row*8+8).name=npc and "idle" or modes[1+row//4].."-"..dirs[1+row%4]
    end
  end)
  return s
end
