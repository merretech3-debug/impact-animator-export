local HttpService=game:GetService("HttpService")
local Players=game:GetService("Players")
local Selection=game:GetService("Selection")
local ChangeHistoryService=game:GetService("ChangeHistoryService")

local VERSION="1.6.1"
local BASE="https://impact-animator-export.onrender.com"

local toolbar=plugin:CreateToolbar("Impact Animator")
local buttonOpen=toolbar:CreateButton("Impact Animator","Import an IMP animation code","")

local widget=plugin:CreateDockWidgetPluginGui(
	"ImpactAnimatorImporterV161",
	DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Float,false,false,500,360,410,300)
)
widget.Title="Impact Animator Importer"

local root=Instance.new("Frame")
root.Size=UDim2.fromScale(1,1)
root.BackgroundColor3=Color3.fromRGB(17,17,20)
root.BorderSizePixel=0
root.Parent=widget

local padding=Instance.new("UIPadding")
padding.PaddingLeft=UDim.new(0,16)
padding.PaddingRight=UDim.new(0,16)
padding.PaddingTop=UDim.new(0,16)
padding.PaddingBottom=UDim.new(0,16)
padding.Parent=root

local layout=Instance.new("UIListLayout")
layout.Padding=UDim.new(0,10)
layout.Parent=root

local function corner(o,r)
	local c=Instance.new("UICorner")
	c.CornerRadius=UDim.new(0,r or 7)
	c.Parent=o
end

local font=Font.new("rbxasset://fonts/families/TitilliumWeb.json",Enum.FontWeight.Bold,Enum.FontStyle.Normal)

local title=Instance.new("TextLabel")
title.Size=UDim2.new(1,0,0,32)
title.BackgroundTransparency=1
title.Text="IMPACT ANIMATOR IMPORTER"
title.TextColor3=Color3.fromRGB(232,35,50)
title.TextSize=18
title.TextXAlignment=Enum.TextXAlignment.Left
title.FontFace=font
title.Parent=root

local version=Instance.new("TextLabel")
version.Size=UDim2.new(1,0,0,20)
version.BackgroundTransparency=1
version.Text="v"..VERSION.." • ANIMSAVES • MULTI-RIG"
version.TextColor3=Color3.fromRGB(232,35,50)
version.TextSize=10
version.TextXAlignment=Enum.TextXAlignment.Left
version.FontFace=font
version.Parent=root

local codeBox=Instance.new("TextBox")
codeBox.Size=UDim2.new(1,0,0,46)
codeBox.BackgroundColor3=Color3.fromRGB(34,34,40)
codeBox.BorderSizePixel=0
codeBox.PlaceholderText="IMPXXXXXXXX"
codeBox.Text=""
codeBox.TextColor3=Color3.new(1,1,1)
codeBox.TextSize=15
codeBox.Font=Enum.Font.Code
codeBox.ClearTextOnFocus=false
codeBox.TextXAlignment=Enum.TextXAlignment.Center
codeBox.Parent=root
corner(codeBox)

local importButton=Instance.new("TextButton")
importButton.Size=UDim2.new(1,0,0,44)
importButton.BackgroundColor3=Color3.fromRGB(205,28,40)
importButton.BorderSizePixel=0
importButton.Text="IMPORT"
importButton.TextColor3=Color3.new(1,1,1)
importButton.TextSize=14
importButton.FontFace=font
importButton.Parent=root
corner(importButton)

local status=Instance.new("TextLabel")
status.Size=UDim2.new(1,0,0,140)
status.BackgroundColor3=Color3.fromRGB(25,25,30)
status.BorderSizePixel=0
status.Text="READY"
status.TextColor3=Color3.fromRGB(232,35,50)
status.TextSize=11
status.TextWrapped=true
status.TextXAlignment=Enum.TextXAlignment.Left
status.TextYAlignment=Enum.TextYAlignment.Top
status.FontFace=font
status.Parent=root
corner(status)

buttonOpen.Click:Connect(function()
	widget.Enabled=not widget.Enabled
end)

local function cf(data)
	if type(data)=="table" and #data>=12 then
		return CFrame.new(table.unpack(data,1,12))
	end
	return CFrame.identity
end

local function color(data)
	if typeof(data)=="Color3" then return data end
	if type(data)=="table" then
		if data.r then return Color3.new(tonumber(data.r) or 0,tonumber(data.g) or 0,tonumber(data.b) or 0) end
		if #data>=3 then return Color3.new(tonumber(data[1]) or 0,tonumber(data[2]) or 0,tonumber(data[3]) or 0) end
	end
	return data
end

local function clean(v)
	return tostring(v or "Untitled"):gsub('[%c/\\:*?"<>|]',"_"):sub(1,70)
end

local fields={
	"Shirt","Pants","GraphicTShirt","Face","Head","Torso","LeftArm","RightArm","LeftLeg","RightLeg",
	"BackAccessory","FaceAccessory","FrontAccessory","HairAccessory","HatAccessory","NeckAccessory","ShouldersAccessory","WaistAccessory",
	"JacketAccessory","SweaterAccessory","ShortsAccessory","LeftShoeAccessory","RightShoeAccessory","DressSkirtAccessory",
	"TShirtAccessory","ShirtAccessory","PantsAccessory",
	"BodyTypeScale","DepthScale","HeadScale","HeightScale","ProportionScale","WidthScale",
	"HeadColor","TorsoColor","LeftArmColor","RightArmColor","LeftLegColor","RightLegColor",
}

local function buildDescription(data)
	local d=Instance.new("HumanoidDescription")
	for _,name in ipairs(fields) do
		local v=data and data[name]
		if v~=nil then
			pcall(function() d[name]=color(v) end)
		end
	end
	return d
end

local function rigFromData(data)
	local rigType=data.RigType=="R6" and Enum.HumanoidRigType.R6 or Enum.HumanoidRigType.R15
	local rig

	local appearance=data.HumanoidDescription or data.Appearance or data.Description
	if type(appearance)=="table" then
		local desc=buildDescription(appearance)
		local ok,result=pcall(function()
			return Players:CreateHumanoidModelFromDescription(desc,rigType)
		end)
		desc:Destroy()
		if ok then rig=result end
	end

	if not rig and tonumber(data.SourceUserId or data.UserId) then
		local ok,desc=pcall(function()
			return Players:GetHumanoidDescriptionFromUserId(tonumber(data.SourceUserId or data.UserId))
		end)
		if ok and desc then
			local ok2,result=pcall(function()
				return Players:CreateHumanoidModelFromDescription(desc,rigType)
			end)
			if ok2 then rig=result end
		end
	end

	if not rig then
		local desc=Instance.new("HumanoidDescription")
		local ok,result=pcall(function()
			return Players:CreateHumanoidModelFromDescription(desc,rigType)
		end)
		desc:Destroy()
		if ok then rig=result end
	end

	if rig then
		rig.Name=clean(data.DisplayName or data.Name or "Rig")
		rig:PivotTo(cf(data.Pivot or data.CFrame or data.Position))
	end

	return rig
end

local function buildPose(data)
	local p=Instance.new("Pose")
	p.Name=tostring(data.name or data.Name or "Pose")
	p.CFrame=cf(data.cframe or data.CFrame)
	p.Weight=tonumber(data.weight or data.Weight) or 1

	local style=data.easingStyle or data.EasingStyle
	local direction=data.easingDirection or data.EasingDirection
	if style then pcall(function() p.EasingStyle=Enum.PoseEasingStyle[style] end) end
	if direction then pcall(function() p.EasingDirection=Enum.PoseEasingDirection[direction] end) end

	for _,child in ipairs(data.children or data.Children or {}) do
		p:AddSubPose(buildPose(child))
	end

	return p
end

local function buildSequence(data,name)
	if type(data)~="table" then return nil,0 end
	local frames=data.keyframes or data.Keyframes
	if type(frames)~="table" then return nil,0 end

	local seq=Instance.new("KeyframeSequence")
	seq.Name=clean(data.name or data.Name or name or "Animation")
	seq.Loop=data.looped==true or data.Loop==true

	local priority=data.priority or data.Priority
	if priority then pcall(function() seq.Priority=Enum.AnimationPriority[priority] end) end

	local count=0
	for _,frame in ipairs(frames) do
		local poses=frame.poses or frame.Poses or {}
		if #poses>0 then
			local k=Instance.new("Keyframe")
			k.Name=tostring(frame.name or frame.Name or ("Frame_%.3f"):format(tonumber(frame.time or frame.Time) or 0))
			k.Time=tonumber(frame.time or frame.Time) or 0

			for _,poseData in ipairs(poses) do
				k:AddPose(buildPose(poseData))
			end

			for _,markerData in ipairs(frame.markers or frame.Markers or {}) do
				local marker=Instance.new("KeyframeMarker")
				marker.Name=tostring(markerData.name or markerData.Name or "Marker")
				marker.Value=markerData.value or markerData.Value
				k:AddMarker(marker)
			end

			seq:AddKeyframe(k)
			count+=1
		end
	end

	if count==0 then
		seq:Destroy()
		return nil,0
	end

	return seq,count
end

local function animContainer(rig)
	local existing=rig:FindFirstChild("AnimSaves")
	if existing then return existing end

	local value=Instance.new("ObjectValue")
	value.Name="AnimSaves"
	value.Parent=rig
	return value
end

local function fetch(code)
	local endpoints={
		BASE.."/api/impact-animator/export/"..HttpService:UrlEncode(code),
		BASE.."/api/export/"..HttpService:UrlEncode(code),
		BASE.."/export/"..HttpService:UrlEncode(code),
	}

	local lastError="NO ENDPOINT RESPONDED"

	for _,url in ipairs(endpoints) do
		local ok,response=pcall(function()
			return HttpService:RequestAsync({
				Url=url,
				Method="GET",
				Headers={["Accept"]="application/json"},
			})
		end)

		if ok and response.Success then
			local decoded=HttpService:JSONDecode(response.Body)
			if decoded.ok==true then
				return decoded.export or decoded.payload or decoded.data or decoded
			end
			lastError=tostring(decoded.error or decoded.message or "UNKNOWN RELAY ERROR")
		else
			lastError=ok and ("HTTP "..tostring(response.StatusCode)) or tostring(response)
		end
	end

	error(lastError)
end

importButton.MouseButton1Click:Connect(function()
	local code=codeBox.Text:upper():gsub("%s","")
	if not code:match("^IMP[%w]+$") then
		status.Text="INVALID CODE"
		return
	end

	importButton.Active=false
	importButton.Text="IMPORTING..."
	status.Text="FETCHING "..code

	local ok,payload=pcall(fetch,code)
	if not ok then
		status.Text="IMPORT FAILED\n"..tostring(payload)
		importButton.Active=true
		importButton.Text="IMPORT"
		return
	end

	local rigs=payload.rigs or payload.Rigs or {}
	if type(rigs)~="table" or #rigs==0 then
		status.Text="IMPORT FAILED\nNO RIG DATA"
		importButton.Active=true
		importButton.Text="IMPORT"
		return
	end

	ChangeHistoryService:SetWaypoint("Before Impact Animator Import")

	local project=Instance.new("Folder")
	project.Name=clean(payload.projectName or payload.ProjectName or payload.name or payload.Name or "Impact Animation")
	project.Parent=workspace

	local rigCount=0
	local keyCount=0

	for index,data in ipairs(rigs) do
		local rig=rigFromData(data)
		if rig then
			rig.Parent=project
			rig:PivotTo(cf(data.Pivot or data.CFrame or data.Position))
			rigCount+=1

			local animation=data.Animation or data.animation
			if not animation and type(payload.keyframeSequences)=="table" then
				animation=payload.keyframeSequences[data.Name] or payload.keyframeSequences[data.DisplayName] or payload.keyframeSequences[index]
			end
			if not animation and type(payload.KeyframeSequences)=="table" then
				animation=payload.KeyframeSequences[data.Name] or payload.KeyframeSequences[index]
			end

			local seq,count=buildSequence(animation,project.Name.."_"..rig.Name)
			if seq then
				local container=animContainer(rig)
				seq.Parent=container
				if container:IsA("ObjectValue") then container.Value=seq end
				seq:SetAttribute("ImpactRigName",rig.Name)
				seq:SetAttribute("ImpactRigIndex",index)
				seq:SetAttribute("ImpactImporterVersion",VERSION)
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
		status.Text=("IMPORT COMPLETE\n%d RIG(S)\n%d KEYFRAME(S)\nEACH ANIMATION IS UNDER ITS RIG > AnimSaves"):format(rigCount,keyCount)
	end

	importButton.Active=true
	importButton.Text="IMPORT"
end)
