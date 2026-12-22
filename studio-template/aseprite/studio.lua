-- Studio Characters • Aseprite 1.3. A working copy never points at the game.
local pc = app.pixelColor
local N, COLS, X, Y = 64, 8, 32, 62
local dirs = {"east","south","west","north"}
local modes = {"idle","walk","carry-idle","carry-walk"}
local function count(slot) return slot == "traveler" and 16 or 1 end
local function tagName(slot, row)
  if slot == "keeper" then return "idle" end
  return modes[1+row//4] .. "-" .. dirs[1+row%4]
end
local function tagged(s,slot)
  assert(s.width==N and s.height==N and s.colorMode==ColorMode.RGB, "SIZE: Keep the 64 x 64 RGBA canvas.")
  local rows=count(slot)
  assert(#s.frames==rows*COLS and #s.tags==rows,"TAGS: Keep all 8-frame animation tags.")
  local found={}
  for _,tag in ipairs(s.tags) do found[tag.name]=tag end
  for row=0,rows-1 do
    local tag=found[tagName(slot,row)]
    assert(tag and tag.aniDir==AniDir.FORWARD and tag.fromFrame.frameNumber==row*COLS+1 and tag.toFrame.frameNumber==(row+1)*COLS,
      "TAGS: Restore " .. tagName(slot,row))
  end
end

-- File / Studio command. Only the designated local working copy can return
-- changes. Studio runs the same validator again before accepting a revision.
function init(plugin)
  -- The extension packer includes the same generator used by the CLI here.
  for _,kind in ipairs({"traveler","keeper"}) do
    local slot=kind
    plugin:newCommand{
      id="HotaruStudioGenerate"..slot,group="sprite_duplicate",
      title=slot=="traveler" and "Studio: Animate Traveler (3 views)" or "Studio: Animate Keeper (1 view)",
      onenabled=function() return app.activeSprite~=nil end,
      onclick=function()
        local ok,err=pcall(function()
          local s=app.activeSprite
          assert(s.width<=4096 and s.height<=4096,"Use a smaller reference.")
          local source=Image(s.width,s.height,ColorMode.RGB)
          source:drawSprite(s,app.activeFrame.frameNumber)
          local result=studioGenerator(source,slot,"custom")
          tagged(result,slot)
          app.activeSprite=result
        end)
        if not ok and app.isUIAvailable then app.alert{title="Studio Characters",text=tostring(err)} end
        return ok
      end
    }
  end
  plugin:newCommand{
    id="HotaruStudioPublish",title="Studio: Save Character for Review",group="file_export_1",
    onenabled=function()
      local s=app.activeSprite
      return s~=nil and app.fs.fileName(s.filename)=="edit.aseprite"
    end,
    onclick=function()
      local ok,err=pcall(function()
        local s=app.activeSprite
        assert(s and app.fs.fileName(s.filename)=="edit.aseprite","Open an edit.aseprite working copy from Studio.")
        local dir=app.fs.filePath(s.filename)
        local file=assert(io.open(app.fs.joinPath(dir,"studio-link.json"),"r"),"Open this file from Studio.")
        local link=json.decode(file:read(8192));file:close()
        assert(link and link.format=="studio-character-edit-v1" and (link.slot=="traveler" or link.slot=="keeper"),"Wrong work folder.")
        tagged(s,link.slot)
        s:saveAs(s.filename)
        local out=assert(io.open(app.fs.joinPath(dir,"studio-ready.txt"),"w"))
        out:write(link.id);out:close()
      end)
      if app.isUIAvailable then
        app.alert{title="Studio Characters",text=ok and "Saved. Return to Studio to review the new version." or tostring(err)}
      end
      return ok
    end
  }
end
function exit(plugin) end

local function export(s,slot,dir)
  tagged(s,slot)
  local atlas=Image(N*COLS,N*count(slot),ColorMode.RGB)
  local data={frames={},meta={app="Studio Characters",format="RGBA8888",image=slot..".png",
    size={w=atlas.width,h=atlas.height},scale="1",slot=slot,pivot={x=X,y=Y},frameTags={},layers={}}}
  for _,layer in ipairs(s.layers) do table.insert(data.meta.layers,{name=layer.name}) end
  for row=0,count(slot)-1 do
    local name=tagName(slot,row)
    table.insert(data.meta.frameTags,{name=name,from=row*COLS,to=(row+1)*COLS-1,direction="forward"})
    for col=0,COLS-1 do
      local idx=row*COLS+col+1
      local ms=math.floor(s.frames[idx].duration*1000+.5)
      assert(ms>=40 and ms<=2000,"TIMING: Frame duration must be 40-2000 ms.")
      local img=Image(N,N,ColorMode.RGB)
      img:drawSprite(s,idx)
      local b=img:shrinkBounds()
      assert(b.width>0 and b.height>0,"EMPTY: Blank frame "..idx)
      local solid=0
      for px in img:pixels(b) do
        local v=px()
        if pc.rgbaA(v)>=128 then
          solid=solid+1
          if pc.rgbaA(v)~=255 then px(pc.rgba(pc.rgbaR(v),pc.rgbaG(v),pc.rgbaB(v),255)) end
        elseif v~=0 then px(0) end
      end
      assert(solid>=30 and solid<N*N*.88,"ALPHA: Frame must contain a visible character with transparency.")
      atlas:drawImage(img,Point(col*N,row*N))
      table.insert(data.frames,{filename=name.."-"..col,frame={x=col*N,y=row*N,w=N,h=N},duration=ms})
    end
  end
  if app.params.action=="generate" then
    s:saveAs(app.fs.joinPath(dir,"source.aseprite"))
  end
  atlas:saveAs(app.fs.joinPath(dir,"sheet.png"))
  local f=assert(io.open(app.fs.joinPath(dir,"sheet.json"),"w"))
  f:write(json.encode(data));f:close()
  print("STUDIO_EXPORTED",slot,#s.frames,#s.layers)
end

-- Batch calls use a clean, Studio-created work folder and a fixed operation.
if not studioGenerator and app.params and app.params.action then
  local slot,dir=app.params.slot,app.params.dir
  assert(slot=="traveler" or slot=="keeper","Unknown character slot")
  local s
  if app.params.action=="read" then
    s=app.open(app.fs.joinPath(dir,"input.aseprite"))
  elseif app.params.action=="generate" then
    local generate=dofile(app.fs.joinPath(app.params.tools,"generate.lua"))
    local source=Image{fromFile=app.fs.joinPath(dir,"input.png")}
    s=generate(source,slot,app.params.layout,app.params.accent,app.params.cloth)
  else
    error("Invalid operation")
  end
  assert(s,"Missing document")
  export(s,slot,dir)
end
