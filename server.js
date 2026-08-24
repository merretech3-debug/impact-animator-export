local HttpService=game:GetService("HttpService")
local Players=game:GetService("Players")
local Selection=game:GetService("Selection")
local ChangeHistoryService=game:GetService("ChangeHistoryService")

local VERSION="1.6.0"
local BASE="https://impact-animator-export.onrender.com"

local toolbar=plugin:CreateToolbar("Impact Animator")
local open=toolbar:CreateButton("Impact Animator Importer","Import an IMP animation code","")
local widget=plugin:CreateDockWidgetPluginGui("ImpactAnimatorImporterV160",DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Float,false,false,500,360,410,300))
widget.Title="Impact Animator Importer"

local root=Instance.new("Frame")
root.Size=UDim2.fromScale(1,1)
root.BackgroundColor3=Color3.fromRGB(17,17,20)
root.BorderSizePixel=0
root.Parent=widget

local pad=Instance.new("UIPadding")
pad.PaddingLeft=UDim.new(0,16)
pad.PaddingRight=UDim.new(0,16)
pad.PaddingTop=UDim.new(0,16)
pad.PaddingBottom=UDim.new(0,16)
pad.Parent=root

local layout=Instance.new("UIListLayout")
layout.Padding=UDim.new(0,10)
layout.Parent=root

local function corner(o)
	local c=Instance.new("UICorner")
	c.CornerRadius=UDim.new(0,7)
	c.Parent=o
end

local title=Instance.new("TextLabel")
title.Size=UDim2.new(1,0,0,34)
title.BackgroundTransparency=1
title.Text="IMPACT ANIMATOR IMPORTER"
title.TextColor3=Color3.fromRGB(205,28,40)
title.TextSize=18
title.Font=Enum.Font.GothamBold
title.TextXAlignment=Enum.TextXAlignment.Left
title.Parent=root

local version=Instance.new("TextLabel")
version.Size=UDim2.new(1,0,0,20)
version.BackgroundTransparency=1
version.Text="v"..VERSION.." • ANIMSAVES MULTI-RIG"
version.TextColor3=Color3.fromRGB(239,39,55)
version.TextSize=10
version.Font=Enum.Font.GothamBold
version.TextXAlignment=Enum.TextXAlignment.Left
version.Parent=root

local box=Instance.new("TextBox")
box.Size=UDim2.new(1,0,0,46)
box.BackgroundColor3=Color3.fromRGB(34,34,40)
box.BorderSizePixel=0
box.PlaceholderText="IMPXXXXXXXX"
box.Text=""
box.TextColor3=Color3.new(1,1,1)
box.TextSize=15
box.Font=Enum.Font.Code
box.ClearTextOnFocus=false
box.TextXAlignment=Enum.TextXAlignment.Center
box.Parent=root
corner(box)

local button=Instance.new("TextButton")
button.Size=UDim2.new(1,0,0,44)
button.BackgroundColor3=Color3.fromRGB(205,28,40)
button.BorderSizePixel=0
button.Text="IMPORT"
button.TextColor3=Color3.new(1,1,1)
button.TextSize=14
button.Font=Enum.Font.GothamBold
button.Parent=root
corner(button)

local status=Instance.new("TextLabel")
status.Size=UDim2.new(1,0,0,140)
status.BackgroundColor3=Color3.fromRGB(25,25,30)
status.BorderSizePixel=0
status.Text="READY"
status.TextColor3=Color3.fromRGB(205,28,40)
status.TextSize=11
status.Font=Enum.Font.GothamBold
status.TextWrapped=true
status.TextXAlignment=Enum.TextXAlignment.Left
status.TextYAlignment=Enum.TextYAlignment.Top
status.Parent=root
corner(status)

open.Click:Connect(function()
	widget.Enabled=not widget.Enabled
end)

local function cf(a)
	if type(a)=="table" and #a>=12 then return CFrame.new(table.unpack(a,1,12)) end
	return CFrame.identity
end

local function sanitize(v)
	return tostring(v or "Untitled"):gsub('[%c/\\:*?"<>|]',"_"):sub(1,60)
end

local function color(v)
	if type(v)=="table" and v.__type=="Color3" then
		return Color3.new(tonumber(v.r) or 0,tonumber(v.g) or 0,tonumber(v.b) or 0)
	end
	return v
end

local props={
	"Shirt","Pants","GraphicTShirt","Face","Head","Torso","LeftArm","RightArm","LeftLeg","RightLeg",
	"BackAccessory","FaceAccessory","FrontAccessory","HairAccessory","HatAccessory","NeckAccessory","ShouldersAccessory","WaistAccessory",
	"JacketAccessory","SweaterAccessory","ShortsAccessory","LeftShoeAccessory","RightShoeAccessory","DressSkirtAccessory","TShirtAccessory","ShirtAccessory","PantsAccessory",
	"BodyTypeScale","DepthScale","HeadScale","HeightScale","ProportionScale","WidthScale",
	"HeadColor","TorsoColor","LeftArmColor","RightArmColor","LeftLegColor","RightLegColor",
}

local function description(data)
	local d=Instance.new("HumanoidDescription")
	for _,p in ipairs(props) do
		if data and data[p]~=nil then
			local v=color(data[p])
			pcall(function() d[p]=v end)
		end
	end
	return d
end

local function createRig(info)
	local rigType=info.RigType=="R6" and Enum.HumanoidRigType.R6 or Enum.HumanoidRigType.R15
	local rig
	if type(info.HumanoidDescription)=="table" then
		local d=description(info.HumanoidDescription)
		local ok,result=pcall(Players.CreateHumanoidModelFromDescription,Players,d,rigType)
		d:Destroy()
		if ok then rig=result end
	end
	if not rig and tonumber(info.SourceUserId) then
		local ok,d=pcall(Players.GetHumanoidDescriptionFromUserId,Players,tonumber(info.SourceUserId))
		if ok and d then
			local ok2,result=pcall(Players.CreateHumanoidModelFromDescription,Players,d,rigType)
			if ok2 then rig=result end
		end
	end
	if not rig then
		local d=Instance.new("HumanoidDescription")
		local ok,result=pcall(Players.CreateHumanoidModelFromDescription,Players,d,rigType)
		d:Destroy()
		if ok then rig=result end
	end
	if not rig then return nil end
	rig.Name=sanitize(info.DisplayName or info.Name or "Rig")
	rig:PivotTo(cf(info.Pivot))
	return rig
end

local function pose(data)
	local p=Instance.new("Pose")
	p.Name=tostring(data.name or "Pose")
	p.CFrame=cf(data.cframe)
	p.Weight=tonumber(data.weight) or 1
	for _,child in ipairs(data.children or {}) do p:AddSubPose(pose(child)) end
	return p
end

local function sequence(data,name)
	if type(data)~="table" or type(data.keyframes)~="table" then return nil,0 end
	local s=Instance.new("KeyframeSequence")
	s.Name=sanitize(data.name or name or "Animation")
	s.Loop=data.looped==true
	local count=0
	for _,frame in ipairs(data.keyframes) do
		local k=Instance.new("Keyframe")
		k.Name=tostring(frame.name or ("Frame_%.3f"):format(tonumber(frame.time) or 0))
		k.Time=tonumber(frame.time) or 0
		for _,pd in ipairs(frame.poses or {}) do k:AddPose(pose(pd)) end
		for _,md in ipairs(frame.markers or {}) do
			local m=Instance.new("KeyframeMarker")
			m.Name=tostring(md.name or "Marker")
			m.Value=md.value
			k:AddMarker(m)
		end
		if #k:GetChildren()>0 then s:AddKeyframe(k) count+=1 else k:Destroy() end
	end
	if count==0 then s:Destroy() return nil,0 end
	return s,count
end

local function redeem(code)
	local response=HttpService:RequestAsync({
		Url=BASE.."/api/impact-animator/export/"..HttpService:UrlEncode(code),
		Method="GET",
	})
	if not response.Success then error("Relay HTTP "..response.StatusCode) end
	local data=HttpService:JSONDecode(response.Body)
	if data.ok~=true or type(data.export)~="table" then error(data.error or "Bad relay payload") end
	return data.export
end

button.MouseButton1Click:Connect(function()
	local code=box.Text:upper():gsub("%s","")
	if not code:match("^IMP[A-Z0-9]+$") then
		status.Text="INVALID CODE"
		return
	end

	button.Text="IMPORTING..."
	button.Active=false

	local ok,payload=pcall(redeem,code)
	if not ok then
		status.Text="IMPORT FAILED\n"..tostring(payload)
		button.Text="IMPORT"
		button.Active=true
		return
	end

	ChangeHistoryService:SetWaypoint("Before Impact Animator Import")

	local project=Instance.new("Folder")
	project.Name=sanitize(payload.projectName or "Impact Animation")
	project.Parent=workspace

	local rigCount=0
	local keyCount=0

	for i,info in ipairs(payload.rigs or {}) do
		local rig=createRig(info)
		if rig then
			rig.Parent=project
			rig:PivotTo(cf(info.Pivot))
			rigCount+=1

			local animData=info.Animation
			if not animData and type(payload.keyframeSequences)=="table" then
				animData=payload.keyframeSequences[info.Name] or payload.keyframeSequences[info.DisplayName]
			end

			local seq,count=sequence(animData,(payload.projectName or "Animation").."_"..rig.Name)
			if seq then
				local animSaves=rig:FindFirstChild("AnimSaves")
				if not animSaves then
					animSaves=Instance.new("ObjectValue")
					animSaves.Name="AnimSaves"
					animSaves.Parent=rig
				end
				seq.Parent=animSaves
				animSaves.Value=seq
				seq:SetAttribute("ImpactRigName",rig.Name)
				seq:SetAttribute("ImpactRigIndex",i)
				keyCount+=count
			end
		end
	end

	if rigCount==0 or keyCount==0 then
		project:Destroy()
		status.Text="IMPORT FAILED\nNO USABLE RIGS OR KEYFRAMES"
	else
		Selection:Set({project})
		ChangeHistoryService:SetWaypoint("Impact Animator Import")
		status.Text="IMPORT COMPLETE\n"..rigCount.." RIG(S)\n"..keyCount.." KEYFRAME(S)\nANIMATIONS STORED UNDER EACH RIG > AnimSaves"
	end

	button.Text="IMPORT"
	button.Active=true
end)
